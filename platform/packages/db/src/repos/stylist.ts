import { isIP } from 'node:net';
import { frameKey } from '@robes/core/looks';
import type { Season } from '@robes/core/taxonomy';
import { type Selectable, sql } from 'kysely';
import type { Db } from '../client';
import type { StylistLooks, StylistSets } from '../database.types';
import {
  NotAdmin,
  NotHerPiece,
  NotHerTag,
  StylistLookEmpty,
  type StylistNotReadyReason,
  StylistSetClosed,
  StylistSetFull,
  StylistSetNotReady,
} from '../errors';
import type { UserId } from '../ids';
import type { AdminActor } from './admin-reads';
import { fileProposals, type LookRole } from './looks';
import { RACK_PIECE_COLUMNS } from './suggested';

// Stylist first looks (plan 2026-12-10-stylist-first-looks): Liberty claims an account, builds its
// three looks here and, later, sends them as suggestions. These rows are never her looks (S1).
//
// Staff-side, like adminReads: every method re-checks the actor's role before touching data and
// audits what it read or changed, so a wiring mistake in a route can't leak or silently write.
// Every query is scoped by the account's id, taken from the set row, never from the request.

// Who may work the styling workbench: the stylist, and admins.
// Her photos a piece to find may carry: one added for her, or a pasted link's (`receipt`).
const STILL_KINDS = ['wishlist', 'receipt'] as const;
const STYLING_ROLES = new Set(['admin', 'stylist']);
// A set starts with three empty looks (positions 0, 1, 2), made with the claim, and grows a look
// at a time as she keeps styling, to thirty at most (Annie, 15 Dec 2026).
export const STYLIST_SET_SIZE = 3;
export const STYLIST_LOOKS_MAX = 30;
// How one piece is worn, as the contract holds it (STYLIST_STYLED_MAX).
const STYLED_MAX = 120;
// A drawing asked for longer ago than this is taken to have died; the look can be drawn again.
const FRAME_CLAIM_MINUTES = 10;

export type StylistSet = Selectable<StylistSets>;
export type StylistLook = Selectable<StylistLooks>;
export interface StylistSetWithLooks extends StylistSet {
  looks: StylistLook[];
}

// One of her pieces on a rack, and how it's worn.
export interface StylistRackPiece {
  pieceId: string;
  role: LookRole | null;
}

// What the workbench changes on one look. Proposals are shaped and checked by the contract.
export interface StylistLookPatch {
  name?: string;
  note?: string | null;
  pieces?: readonly StylistRackPiece[];
  proposals?: readonly Record<string, unknown>[];
  styling?: Readonly<Record<string, string>>;
  tags?: readonly string[];
  seasons?: readonly Season[];
}

// A look's rack as stored (pieces and proposals are jsonb arrays the repo and contract wrote).
function rackOf(look: Pick<StylistLook, 'pieces' | 'proposals'>) {
  const pieces = (Array.isArray(look.pieces) ? look.pieces : []) as unknown as StylistRackPiece[];
  const proposals = (Array.isArray(look.proposals) ? look.proposals : []) as unknown as {
    key?: string;
    name: string;
    brand?: string | null;
    wishlistItemId?: string | null;
  }[];
  return { pieces, proposals };
}

// How each piece on a look is worn, as stored: a note per row still on the rack, never empty.
export function stylingOf(
  look: Pick<StylistLook, 'pieces' | 'proposals' | 'styling'>,
): Record<string, string> {
  const raw = look.styling;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const { pieces, proposals } = rackOf(look);
  return onRack(pieces, proposals, raw as Record<string, unknown>);
}

// The notes kept for a rack: one per piece or piece to find on it, trimmed, the empty ones gone.
function onRack(
  pieces: readonly StylistRackPiece[],
  proposals: readonly { key?: unknown }[],
  styling: Readonly<Record<string, unknown>>,
): Record<string, string> {
  const keys = [
    ...pieces.map((p) => p.pieceId),
    ...proposals.flatMap((p) => (typeof p.key === 'string' ? [p.key] : [])),
  ];
  return Object.fromEntries(
    keys.flatMap((k) => {
      const note = styling[k];
      const worn = typeof note === 'string' ? note.trim().slice(0, STYLED_MAX) : '';
      return worn ? [[k, worn]] : [];
    }),
  );
}

// The key of the rack a drawing shows, how each piece is worn included, as a sent look will
// compute it (`frameKey`): a note changed leaves the drawing stale, as a piece changed does.
export function stylistFrameKey(
  look: Pick<StylistLook, 'pieces' | 'proposals' | 'styling'>,
): string {
  const { pieces, proposals } = rackOf(look);
  return frameKey(
    pieces.map((p) => p.pieceId),
    proposals,
    stylingOf(look),
  );
}

export type StylistFrameClaim =
  | { claimed: true; userId: string; frameKey: string }
  | {
      claimed: false;
      userId: string;
      frameKey: string;
      status: 'pending' | 'ready';
      jobId: string | null;
    };

// The style panel's bounds (plan §5.3): enough to read her taste, never her whole history.
const STYLE_LIMITS = {
  inspiration: 24,
  kept: 40,
  wears: 60,
  suggestions: 40,
  memory: 40,
  brief: 60,
} as const;
// The members list: newest first; the workbench is for new members (§5.1).
const MEMBERS_LIMIT = 200;
// A suggestion Robes made (looks-entity's ROBES_SOURCES), and the looks she made herself.
const ROBES_LOOK_SOURCES = ['generated', 'today', 'travel', 'seed', 'stylist'] as const;
const HER_LOOK_SOURCES = ['manual', 'wear', 'variant'] as const;

// A photo as { id, status, renditions } (the app signs it), from a column naming its asset.
const photoOf = (column: string) =>
  sql<unknown>`(select json_build_object('id', a.id, 'status', a.status, 'renditions', a.renditions)
    from app.assets a where a.id = ${sql.raw(column)} and a.deleted_at is null)`;
// Her latest answer to Google Gemini reading her photos (consents are append-only).
const aiYes = (userColumn: string) =>
  sql<boolean>`coalesce((select c.granted from app.consents c where c.user_id = ${sql.raw(userColumn)}
    and c.kind = 'ai_processing' order by c.created_at desc limit 1), false)`;
// The names of a look's pieces, in rack order, then its pieces to find. A piece to find without
// a name is left out: one in a tester's inspiration took the Styling page down (11 Dec 2026).
const lookPieceNames = sql<string[]>`array(
  select w.label from app.look_pieces lp
  join app.wardrobe_items w on w.id = lp.wardrobe_item_id and w.user_id = lp.user_id
  where lp.look_id = looks.id and lp.user_id = looks.user_id order by lp.position)
  || array(select p ->> 'name' from jsonb_array_elements(
    case when jsonb_typeof(looks.proposals) = 'array' then looks.proposals else '[]'::jsonb end) p
    where jsonb_typeof(p -> 'name') = 'string' and p ->> 'name' <> '')`;
const wearsOf = sql<string>`(select count(*) from app.wears x
  where x.look_id = looks.id and x.user_id = looks.user_id)`;
const lastWornOf = sql<string | null>`(select max(x.worn_on)::text from app.wears x
  where x.look_id = looks.id and x.user_id = looks.user_id)`;

export function stylistRepo(db: Db) {
  async function authorise(actor: AdminActor): Promise<void> {
    const row = await db
      .selectFrom('adminUsers')
      .select('role')
      .where('userId', '=', actor.admin)
      .executeTakeFirst();
    if (!row || !STYLING_ROLES.has(row.role)) throw new NotAdmin();
  }

  async function audit(
    actor: AdminActor,
    action: string,
    subject: {
      userId: string | null;
      table: string;
      id: string | null;
      detail?: Record<string, unknown>;
    },
  ): Promise<void> {
    await db
      .insertInto('auditLog')
      .values({
        actorId: actor.admin,
        action,
        subjectUserId: subject.userId,
        subjectTable: subject.table,
        subjectId: subject.id,
        detail: JSON.stringify(subject.detail ?? {}),
        ip: isIP(actor.ip) ? actor.ip : null,
      })
      .execute();
  }

  async function withLooks(set: StylistSet): Promise<StylistSetWithLooks> {
    const looks = await db
      .selectFrom('stylistLooks')
      .selectAll()
      .where('setId', '=', set.id)
      .where('userId', '=', set.userId)
      .orderBy('position')
      .execute();
    return { ...set, looks };
  }

  // What the workbench draws from: her pieces with their wears, her wishlist, and her twin.
  async function wardrobeOf(userId: string) {
    const [pieces, wishlist, member, tags] = await Promise.all([
      db
        .selectFrom('wardrobeItems')
        .select([
          'id',
          'label',
          'category',
          'color',
          'brand',
          'heroPosition',
          'pictureUrl',
          photoOf('wardrobe_items.image_asset_id').as('image'),
          sql<string>`(select count(*) from app.wears x where x.user_id = wardrobe_items.user_id
            and wardrobe_items.id = any(x.piece_ids))`.as('wears'),
        ])
        .where('userId', '=', userId)
        .where('deletedAt', 'is', null)
        .orderBy('createdAt', 'desc')
        .execute(),
      db
        .selectFrom('wishlistItems')
        .select([
          'id',
          'label',
          'category',
          'color',
          'brand',
          'price',
          'currency',
          'sourceUrl',
          'pictureUrl',
          photoOf('wishlist_items.image_asset_id').as('image'),
        ])
        .where('userId', '=', userId)
        .where('deletedAt', 'is', null)
        .where('promotedItemId', 'is', null)
        .orderBy('createdAt', 'desc')
        .execute(),
      db
        .selectFrom('users as u')
        .leftJoin('profiles as p', 'p.id', 'u.id')
        .leftJoin('avatars as av', 'av.userId', 'u.id')
        .select(['u.id', 'p.firstName', 'p.currency', 'p.genderIdentity', 'av.twinAssetId'])
        .where('u.id', '=', userId)
        .executeTakeFirstOrThrow(),
      // Her tags as her drawer lists them: the only ones a workbench look may carry.
      db
        .selectFrom('tags')
        .select(['id', 'label', 'isSeed', 'createdAt'])
        .where('userId', '=', userId)
        .where('kind', '=', 'wear_for')
        .where('deletedAt', 'is', null)
        .execute(),
    ]);
    return { pieces, wishlist, member, tags };
  }

  // A set's looks with their drawings' photos.
  async function looksOf(set: StylistSet) {
    return db
      .selectFrom('stylistLooks')
      .selectAll()
      .select(photoOf('stylist_looks.frame_asset_id').as('frame'))
      .where('setId', '=', set.id)
      .where('userId', '=', set.userId)
      .orderBy('position')
      .execute();
  }

  return {
    // Members a stylist could style (§5.1): a piece filed and a yes to Gemini reading her photos.
    // A member styled before is still listed: her set stays open after a send (Annie, 15 Dec
    // 2026). An open set shows who started it. One audit row for the list.
    async members(actor: AdminActor) {
      await authorise(actor);
      const rows = await db
        .selectFrom('users as u')
        .leftJoin('profiles as p', 'p.id', 'u.id')
        .leftJoin('avatars as av', 'av.userId', 'u.id')
        .leftJoin('stylistSets as s', (j) =>
          j.onRef('s.userId', '=', 'u.id').on('s.status', '=', 'open'),
        )
        .leftJoin('users as holder', 'holder.id', 's.claimedBy')
        .select([
          'u.id',
          'u.email',
          'u.createdAt',
          'p.firstName',
          'av.twinAssetId',
          's.id as setId',
          's.claimedBy',
          'holder.name as claimedByName',
          sql<string>`(select count(*) from app.wardrobe_items w
            where w.user_id = u.id and w.deleted_at is null)`.as('pieces'),
          sql<string>`(select count(*) from app.looks l where l.user_id = u.id
            and l.deleted_at is null and l.status = 'saved' and l.source <> 'capture')`.as('looks'),
          sql<string>`(select count(*) from app.looks l where l.user_id = u.id
            and l.deleted_at is null and l.source = 'capture')`.as('inspiration'),
        ])
        .where(aiYes('u.id'))
        .where(({ exists, selectFrom }) =>
          exists(
            selectFrom('wardrobeItems as w')
              .select('w.id')
              .whereRef('w.userId', '=', 'u.id')
              .where('w.deletedAt', 'is', null),
          ),
        )
        .orderBy('u.createdAt', 'desc')
        .limit(MEMBERS_LIMIT)
        .execute();
      await audit(actor, 'stylist.members.read', {
        userId: null,
        table: 'users',
        id: null,
        detail: { count: rows.length },
      });
      return rows.map((r) => ({
        ...r,
        pieces: Number(r.pieces),
        looks: Number(r.looks),
        inspiration: Number(r.inspiration),
      }));
    },

    // Her style, read-only (§5.3, S10): what she was inspired by, made, kept and wore, what she
    // said to Robes (her verdicts, and the brief lines she kept or struck as Not me), and her
    // Style DNA. Undefined when there's no account. Audited.
    async style(actor: AdminActor, userId: string) {
      await authorise(actor);
      const exists = await db
        .selectFrom('users')
        .select('id')
        .where('id', '=', userId)
        .executeTakeFirst();
      if (!exists) return undefined;
      const [profile, colouring, brief, inspiration, kept, wears, suggestions, memory] =
        await Promise.all([
          db
            .selectFrom('profiles')
            .select([
              'firstName',
              'genderIdentity',
              'styleArchetypes',
              'styleIcons',
              'styleBrands',
              'homeCity',
              'currency',
              'investmentLevel',
              'heightCm',
              'sizeUk',
              'shoeUk',
            ])
            .where('id', '=', userId)
            .executeTakeFirst(),
          db
            .selectFrom('styleProfiles')
            .select(['season', 'undertone', 'contrast'])
            .where('userId', '=', userId)
            .executeTakeFirst(),
          db
            .selectFrom('styleBriefLines')
            .select(['id', 'list', 'state', 'text'])
            .where('userId', '=', userId)
            .orderBy('list')
            .orderBy('createdAt', 'desc')
            .limit(STYLE_LIMITS.brief)
            .execute(),
          db
            .selectFrom('looks')
            .select([
              'id',
              'name',
              'createdAt',
              photoOf('looks.photo_asset_id').as('image'),
              lookPieceNames.as('pieces'),
            ])
            .where('userId', '=', userId)
            .where('deletedAt', 'is', null)
            .where('source', '=', 'capture')
            .orderBy('createdAt', 'desc')
            .limit(STYLE_LIMITS.inspiration)
            .execute(),
          db
            .selectFrom('looks')
            .select([
              'id',
              'name',
              'source',
              'createdAt',
              photoOf(
                'coalesce(looks.render_asset_id, looks.photo_asset_id, looks.frame_asset_id)',
              ).as('image'),
              lookPieceNames.as('pieces'),
              wearsOf.as('wears'),
              lastWornOf.as('lastWornOn'),
            ])
            .where('userId', '=', userId)
            .where('deletedAt', 'is', null)
            .where('status', '=', 'saved')
            .where('source', 'in', HER_LOOK_SOURCES)
            .orderBy(wearsOf, 'desc')
            .orderBy('createdAt', 'desc')
            .limit(STYLE_LIMITS.kept)
            .execute(),
          db
            .selectFrom('wears')
            .leftJoin('looks', (j) =>
              j.onRef('looks.id', '=', 'wears.lookId').onRef('looks.userId', '=', 'wears.userId'),
            )
            .select([
              'wears.id',
              sql<string>`wears.worn_on::text`.as('wornOn'),
              'looks.name as lookName',
              sql<
                string[]
              >`array(select w.label from unnest(wears.piece_ids) with ordinality as x(id, n)
                join app.wardrobe_items w on w.id = x.id and w.user_id = wears.user_id order by x.n)`.as(
                'pieces',
              ),
            ])
            .where('wears.userId', '=', userId)
            .orderBy('wears.wornOn', 'desc')
            .limit(STYLE_LIMITS.wears)
            .execute(),
          // A suggestion she saved, or deleted (soft): passed.
          db
            .selectFrom('looks')
            .select([
              'id',
              'name',
              'source',
              'createdAt',
              sql<'saved' | 'passed'>`case when looks.status = 'saved' and looks.deleted_at is null
                then 'saved' else 'passed' end`.as('verdict'),
              photoOf('coalesce(looks.render_asset_id, looks.frame_asset_id)').as('image'),
            ])
            .where('userId', '=', userId)
            .where('source', 'in', ROBES_LOOK_SOURCES)
            .where((eb) =>
              eb.or([
                eb.and([eb('status', '=', 'saved'), eb('deletedAt', 'is', null)]),
                eb.and([eb('status', '=', 'suggested'), eb('deletedAt', 'is not', null)]),
              ]),
            )
            .orderBy('createdAt', 'desc')
            .limit(STYLE_LIMITS.suggestions)
            .execute(),
          db
            .selectFrom('styleMemory')
            .select(['id', 'kind', 'subject', 'body', 'verdict', 'createdAt'])
            .where('userId', '=', userId)
            .where('verdict', 'is not', null)
            .orderBy('createdAt', 'desc')
            .limit(STYLE_LIMITS.memory)
            .execute(),
        ]);
      await audit(actor, 'stylist.style.read', { userId, table: 'users', id: userId });
      return {
        profile: profile ?? null,
        colouring: colouring ?? null,
        brief,
        inspiration,
        kept: kept.map((l) => ({ ...l, wears: Number(l.wears) })),
        wears,
        suggestions,
        memory,
      };
    },

    // The workbench (§5.2): a set with its looks and their drawings, and her wardrobe to style
    // from. Null when there's no set. Audited as a read of the set.
    async bench(actor: AdminActor, setId: string) {
      await authorise(actor);
      const set = await db
        .selectFrom('stylistSets')
        .selectAll()
        .where('id', '=', setId)
        .executeTakeFirst();
      if (!set) return null;
      const [looks, wardrobe] = await Promise.all([looksOf(set), wardrobeOf(set.userId)]);
      // What she has done with each look sent: still in her Suggested, saved, or let go.
      const sentIds = looks.flatMap((l) => (l.sentLookId ? [l.sentLookId] : []));
      const hers = sentIds.length
        ? await db
            .selectFrom('looks')
            .select(['id', 'status', 'deletedAt'])
            .where('userId', '=', set.userId)
            .where('id', 'in', sentIds)
            .execute()
        : [];
      const herState = new Map(
        hers.map((l) => [
          l.id,
          l.deletedAt
            ? ('deleted' as const)
            : l.status === 'saved'
              ? ('saved' as const)
              : ('suggested' as const),
        ]),
      );
      await audit(actor, 'stylist.set.read', {
        userId: set.userId,
        table: 'stylist_sets',
        id: set.id,
      });
      return {
        set,
        looks: looks.map((l) => ({
          ...l,
          // A sent look she has since deleted outright reads as let go.
          her: l.sentLookId ? (herState.get(l.sentLookId) ?? ('deleted' as const)) : null,
        })),
        pieces: wardrobe.pieces.map((p) => ({ ...p, wears: Number(p.wears) })),
        wishlist: wardrobe.wishlist,
        member: wardrobe.member,
        tags: wardrobe.tags,
      };
    },

    // The sets with a look sent, the latest send first (Annie, 11 Dec: a record of what went, to
    // revisit): whose, when last, by whom, and what she has done with the looks since. A set sent
    // stays open (Annie, 15 Dec 2026), so it is listed by its last send. One audit row.
    async sentSets(actor: AdminActor) {
      await authorise(actor);
      const rows = await db
        .selectFrom('stylistSets as s')
        .innerJoin('users as u', 'u.id', 's.userId')
        .leftJoin('profiles as p', 'p.id', 's.userId')
        .leftJoin('users as holder', 'holder.id', 's.claimedBy')
        .select([
          's.id',
          's.userId',
          's.sentAt',
          'u.email',
          'p.firstName',
          'holder.name as sentByName',
          sql<string>`(select count(*) from app.stylist_looks sl
            where sl.set_id = s.id and sl.sent_look_id is not null)`.as('looks'),
          sql<string>`(select count(*) from app.stylist_looks sl join app.looks l
            on l.id = sl.sent_look_id and l.user_id = sl.user_id
            where sl.set_id = s.id and l.deleted_at is null and l.status = 'saved')`.as('saved'),
          sql<string>`(select count(*) from app.stylist_looks sl join app.looks l
            on l.id = sl.sent_look_id and l.user_id = sl.user_id
            where sl.set_id = s.id and l.deleted_at is not null)`.as('deleted'),
        ])
        .where('s.sentAt', 'is not', null)
        .orderBy('s.sentAt', 'desc')
        .limit(MEMBERS_LIMIT)
        .execute();
      await audit(actor, 'stylist.sent.read', {
        userId: null,
        table: 'stylist_sets',
        id: null,
        detail: { count: rows.length },
      });
      return rows.map((r) => ({
        ...r,
        looks: Number(r.looks),
        saved: Number(r.saved),
        deleted: Number(r.deleted),
      }));
    },

    // Opens the account's set and its three empty looks, claimed by the actor. An open set is the
    // styling team's, not one stylist's (Annie, 11 Dec 2026: she opened a set and Liberty, who
    // does the work, saw it Taken): claiming it again, by anyone, returns it, and `claimedBy`
    // only says who started it. A set stays open after a send, so styling her goes on in it
    // (Annie, 15 Dec 2026). Null when there's no account.
    async claim(actor: AdminActor, userId: string): Promise<StylistSetWithLooks | null> {
      await authorise(actor);
      const user = await db
        .selectFrom('users')
        .select('id')
        .where('id', '=', userId)
        .executeTakeFirst();
      if (!user) return null;
      const set = await db.transaction().execute(async (trx) => {
        // Serialises two claims of one account: the second waits, then finds the first's set.
        await trx
          .selectFrom('users')
          .select('id')
          .where('id', '=', userId)
          .forUpdate()
          .executeTakeFirstOrThrow();
        const open = await trx
          .selectFrom('stylistSets')
          .selectAll()
          .where('userId', '=', userId)
          .where('status', '=', 'open')
          .executeTakeFirst();
        if (open) return { set: open, created: false };
        const made = await trx
          .insertInto('stylistSets')
          .values({ userId, claimedBy: actor.admin })
          .returningAll()
          .executeTakeFirstOrThrow();
        await trx
          .insertInto('stylistLooks')
          .values(
            Array.from({ length: STYLIST_SET_SIZE }, (_, position) => ({
              setId: made.id,
              userId,
              position,
            })),
          )
          .execute();
        return { set: made, created: true };
      });
      if (set.created) {
        await audit(actor, 'stylist.claim', { userId, table: 'stylist_sets', id: set.set.id });
      }
      return withLooks(set.set);
    },

    // The account's current set (open, else sent) with its looks; null when it has none.
    async current(actor: AdminActor, userId: string): Promise<StylistSetWithLooks | null> {
      await authorise(actor);
      const set = await db
        .selectFrom('stylistSets')
        .selectAll()
        .where('userId', '=', userId)
        .where('status', 'in', ['open', 'sent'])
        // An open set before one sent before sets stayed open (Annie, 15 Dec 2026).
        .orderBy(({ case: c }) => c().when('status', '=', 'open').then(0).else(1).end())
        .orderBy('createdAt', 'desc')
        .executeTakeFirst();
      if (!set) return null;
      await audit(actor, 'stylist.set.read', { userId, table: 'stylist_sets', id: set.id });
      return withLooks(set);
    },

    // A set by id, with its looks; null when there's none.
    async get(actor: AdminActor, setId: string): Promise<StylistSetWithLooks | null> {
      await authorise(actor);
      const set = await db
        .selectFrom('stylistSets')
        .selectAll()
        .where('id', '=', setId)
        .executeTakeFirst();
      if (!set) return null;
      await audit(actor, 'stylist.set.read', {
        userId: set.userId,
        table: 'stylist_sets',
        id: set.id,
      });
      return withLooks(set);
    },

    // Changes one look of an open set, never one sent (StylistSetClosed: it is the record). Her
    // pieces must be hers and still in her wardrobe (NotHerPiece names the rest); a piece twice
    // keeps its first row. How a piece is worn is kept only for rows still on the rack. Null when
    // there's no look.
    async patchLook(
      actor: AdminActor,
      lookId: string,
      patch: StylistLookPatch,
    ): Promise<(StylistLook & { frame: unknown }) | null> {
      await authorise(actor);
      const look = await db
        .selectFrom('stylistLooks as l')
        .innerJoin('stylistSets as s', (j) =>
          j.onRef('s.id', '=', 'l.setId').onRef('s.userId', '=', 'l.userId'),
        )
        .select([
          'l.id',
          'l.userId',
          'l.pieces',
          'l.proposals',
          'l.styling',
          'l.sentLookId',
          's.status',
        ])
        .where('l.id', '=', lookId)
        .executeTakeFirst();
      if (!look) return null;
      if (look.status !== 'open' || look.sentLookId) throw new StylistSetClosed();

      let pieces: StylistRackPiece[] | undefined;
      if (patch.pieces) {
        const seen = new Set<string>();
        pieces = patch.pieces.filter((p) => !seen.has(p.pieceId) && seen.add(p.pieceId));
        const ids = pieces.map((p) => p.pieceId);
        const owned = ids.length
          ? await db
              .selectFrom('wardrobeItems')
              .select('id')
              .where('userId', '=', look.userId)
              .where('id', 'in', ids)
              .where('deletedAt', 'is', null)
              .execute()
          : [];
        const hers = new Set(owned.map((r) => r.id));
        const not = ids.filter((id) => !hers.has(id));
        if (not.length) throw new NotHerPiece(not);
      }
      // Tags are hers, as her list holds them now; the stored label is her own spelling.
      let tags: string[] | undefined;
      if (patch.tags) {
        const wanted = [...new Set(patch.tags.map((t) => t.trim()).filter(Boolean))];
        const rows = wanted.length
          ? await db
              .selectFrom('tags')
              .select(['label', sql<string>`lower(label)`.as('folded')])
              .where('userId', '=', look.userId)
              .where('kind', '=', 'wear_for')
              .where('deletedAt', 'is', null)
              .where(
                sql<string>`lower(label)`,
                'in',
                wanted.map((t) => t.toLowerCase()),
              )
              .execute()
          : [];
        const byFold = new Map(rows.map((r) => [r.folded, r.label]));
        const not = wanted.filter((t) => !byFold.has(t.toLowerCase()));
        if (not.length) throw new NotHerTag(not);
        tags = [...new Set(wanted.map((t) => byFold.get(t.toLowerCase()) ?? t))];
      }
      // A piece to find's photo is one of hers that Liberty added or a pasted link stored, never
      // another account's or another kind of hers (Annie, 11 Dec).
      const stillIds = [
        ...new Set(
          (patch.proposals ?? []).flatMap((p) =>
            typeof p.stillAssetId === 'string' ? [p.stillAssetId] : [],
          ),
        ),
      ];
      if (stillIds.length) {
        const stills = await db
          .selectFrom('assets')
          .select('id')
          .where('userId', '=', look.userId)
          .where('id', 'in', stillIds)
          .where('kind', 'in', [...STILL_KINDS])
          .where('status', '!=', 'deleted')
          .execute();
        const hers = new Set(stills.map((r) => r.id));
        const not = stillIds.filter((id) => !hers.has(id));
        if (not.length) throw new NotHerPiece(not);
      }
      // A piece to find that stands for a wish names one of hers, still on her wishlist.
      const wishIds = [
        ...new Set(
          (patch.proposals ?? []).flatMap((p) =>
            typeof p.wishlistItemId === 'string' ? [p.wishlistItemId] : [],
          ),
        ),
      ];
      if (wishIds.length) {
        const wishes = await db
          .selectFrom('wishlistItems')
          .select('id')
          .where('userId', '=', look.userId)
          .where('id', 'in', wishIds)
          .where('deletedAt', 'is', null)
          .execute();
        const hers = new Set(wishes.map((r) => r.id));
        const not = wishIds.filter((id) => !hers.has(id));
        if (not.length) throw new NotHerPiece(not);
      }

      // How each piece is worn, for the rack as it will stand: a row taken off takes its note.
      const was = rackOf(look);
      const styling =
        pieces || patch.proposals || patch.styling
          ? onRack(
              pieces ?? was.pieces,
              patch.proposals ?? was.proposals,
              patch.styling ?? stylingOf(look),
            )
          : undefined;

      const row = await db
        .updateTable('stylistLooks')
        .set({
          ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
          ...(patch.note !== undefined ? { note: patch.note?.trim() || null } : {}),
          ...(pieces ? { pieces: JSON.stringify(pieces) } : {}),
          ...(patch.proposals ? { proposals: JSON.stringify(patch.proposals) } : {}),
          ...(styling ? { styling: JSON.stringify(styling) } : {}),
          ...(tags ? { tags } : {}),
          ...(patch.seasons ? { seasons: [...new Set(patch.seasons)] } : {}),
        })
        .where('id', '=', lookId)
        .where('userId', '=', look.userId)
        .returningAll()
        .returning(photoOf('stylist_looks.frame_asset_id').as('frame'))
        .executeTakeFirstOrThrow();
      // What changed, never the words or pieces themselves.
      await audit(actor, 'stylist.look.update', {
        userId: look.userId,
        table: 'stylist_looks',
        id: lookId,
        detail: { fields: Object.keys(patch).sort() },
      });
      return row;
    },

    // Asks for a drawing of a look's rack as it stands now (plan 2026-12-10, PR 3). Claimed: the
    // caller starts the job (`frameJob` once it is queued, `releaseFrame` if it can't be). Not
    // claimed: that rack is drawn already, or drawing (its job, once recorded). Null when there's
    // no look; StylistSetClosed once the look is sent or its set stood down; StylistLookEmpty with
    // nothing on the rack to draw.
    async claimFrame(actor: AdminActor, lookId: string): Promise<StylistFrameClaim | null> {
      await authorise(actor);
      const look = await db
        .selectFrom('stylistLooks as l')
        .innerJoin('stylistSets as s', (j) =>
          j.onRef('s.id', '=', 'l.setId').onRef('s.userId', '=', 'l.userId'),
        )
        .select([
          'l.id',
          'l.userId',
          'l.pieces',
          'l.proposals',
          'l.styling',
          'l.frameKey',
          'l.frameAssetId',
          'l.renderJobId',
          'l.sentLookId',
          's.status',
        ])
        .where('l.id', '=', lookId)
        .executeTakeFirst();
      if (!look) return null;
      if (look.status !== 'open' || look.sentLookId) throw new StylistSetClosed();
      const { pieces, proposals } = rackOf(look);
      if (pieces.length + proposals.length === 0) throw new StylistLookEmpty();
      const key = stylistFrameKey(look);
      if (look.frameAssetId && look.frameKey === key) {
        return {
          claimed: false,
          userId: look.userId,
          frameKey: key,
          status: 'ready',
          jobId: look.renderJobId,
        };
      }
      const renderKey = `frame:${key}`;
      const claimed = await db
        .updateTable('stylistLooks')
        .set({
          renderKey,
          renderStatus: 'pending',
          renderJobId: null,
          renderClaimedAt: sql`now()`,
        })
        .where('id', '=', lookId)
        .where('userId', '=', look.userId)
        .where((eb) =>
          eb.or([
            eb('renderKey', 'is', null),
            eb('renderKey', '<>', renderKey),
            eb('renderStatus', 'is distinct from', 'pending'),
            eb(
              'renderClaimedAt',
              '<',
              sql<Date>`now() - make_interval(mins => ${FRAME_CLAIM_MINUTES})`,
            ),
          ]),
        )
        .returning('id')
        .executeTakeFirst();
      if (!claimed) {
        const now = await db
          .selectFrom('stylistLooks')
          .select('renderJobId')
          .where('id', '=', lookId)
          .executeTakeFirst();
        return {
          claimed: false,
          userId: look.userId,
          frameKey: key,
          status: 'pending',
          jobId: now?.renderJobId ?? null,
        };
      }
      await audit(actor, 'stylist.frame.request', {
        userId: look.userId,
        table: 'stylist_looks',
        id: lookId,
      });
      return { claimed: true, userId: look.userId, frameKey: key };
    },

    // The job drawing a claimed rack, recorded so a second ask returns it.
    async frameJob(actor: AdminActor, lookId: string, key: string, jobId: string): Promise<void> {
      await authorise(actor);
      await db
        .updateTable('stylistLooks')
        .set({ renderJobId: jobId })
        .where('id', '=', lookId)
        .where('renderKey', '=', `frame:${key}`)
        .where('renderStatus', '=', 'pending')
        .execute();
    },

    // Nothing started: the claim is given back, so the look can be asked for again.
    async releaseFrame(actor: AdminActor, lookId: string, key: string): Promise<void> {
      await authorise(actor);
      await db
        .updateTable('stylistLooks')
        .set({ renderKey: null, renderStatus: null, renderClaimedAt: null })
        .where('id', '=', lookId)
        .where('renderKey', '=', `frame:${key}`)
        .where('renderStatus', '=', 'pending')
        .where('renderJobId', 'is', null)
        .execute();
    },

    // Whose account a Shop search on an open set is for, so it runs in her market, sizes and
    // level (§5.2). Null unless the set is open. Audited without her words or the stylist's.
    async shopFor(actor: AdminActor, setId: string): Promise<string | null> {
      await authorise(actor);
      const set = await db
        .selectFrom('stylistSets')
        .select(['id', 'userId'])
        .where('id', '=', setId)
        .where('status', '=', 'open')
        .executeTakeFirst();
      if (!set) return null;
      await audit(actor, 'stylist.shop.search', {
        userId: set.userId,
        table: 'stylist_sets',
        id: set.id,
      });
      return set.userId;
    },

    // Add to wishlist by photo or pasted link (Annie, 11 Dec): her id for an open set, audited,
    // for the photo to be stored in her account or the link read as hers.
    async addFor(actor: AdminActor, setId: string, how: 'photo' | 'link'): Promise<UserId | null> {
      await authorise(actor);
      const set = await db
        .selectFrom('stylistSets')
        .select(['id', 'userId'])
        .where('id', '=', setId)
        .where('status', '=', 'open')
        .executeTakeFirst();
      if (!set) return null;
      await audit(actor, `stylist.wish.${how}`, {
        userId: set.userId,
        table: 'stylist_sets',
        id: set.id,
      });
      return set.userId as UserId;
    },

    // A photo added for her, as the workbench shows it: hers, of a kind a piece to find carries.
    async photo(actor: AdminActor, setId: string, assetId: string) {
      await authorise(actor);
      const row = await db
        .selectFrom('assets as a')
        .innerJoin('stylistSets as s', 's.userId', 'a.userId')
        .select([
          'a.id',
          'a.userId',
          'a.kind',
          'a.status',
          'a.renditions',
          'a.hasCutout',
          'a.catalogBase',
        ])
        .where('s.id', '=', setId)
        .where('a.id', '=', assetId)
        .where('a.kind', 'in', [...STILL_KINDS])
        .where('a.status', '!=', 'deleted')
        .executeTakeFirst();
      if (!row) return null;
      await audit(actor, 'stylist.wish.photo.read', {
        userId: row.userId,
        table: 'assets',
        id: row.id,
      });
      return { ...row, userId: row.userId as UserId };
    },

    // A link read for this set (its job names the set), as far as it has got.
    async link(actor: AdminActor, setId: string, jobId: string) {
      await authorise(actor);
      const row = await db
        .selectFrom('generationJobs as j')
        .innerJoin('stylistSets as s', 's.userId', 'j.userId')
        .select(['j.id', 'j.userId', 'j.status', 'j.output'])
        .where('s.id', '=', setId)
        .where('j.id', '=', jobId)
        .where('j.kind', '=', 'link_import')
        .where(sql<string>`j.input->>'stylistSetId'`, '=', setId)
        .executeTakeFirst();
      if (!row) return null;
      await audit(actor, 'stylist.wish.link.read', {
        userId: row.userId,
        table: 'generation_jobs',
        id: row.id,
      });
      const output = (row.output ?? {}) as { inboxId?: unknown };
      return {
        userId: row.userId as UserId,
        status: row.status,
        inboxId: typeof output.inboxId === 'string' ? output.inboxId : null,
      };
    },

    // Adds an empty look to an open set, after its last (Annie, 15 Dec 2026: styling her goes on
    // after a send). Null when there's no open set; StylistSetFull at thirty looks.
    async addLook(actor: AdminActor, setId: string): Promise<string | null> {
      await authorise(actor);
      const added = await db.transaction().execute(async (trx) => {
        // Serialises two adds to one set: the second waits, then takes the next place.
        const set = await trx
          .selectFrom('stylistSets')
          .select(['id', 'userId'])
          .where('id', '=', setId)
          .where('status', '=', 'open')
          .forUpdate()
          .executeTakeFirst();
        if (!set) return null;
        const last = await trx
          .selectFrom('stylistLooks')
          .select(({ fn }) => fn.max('position').as('position'))
          .where('setId', '=', set.id)
          .where('userId', '=', set.userId)
          .executeTakeFirst();
        const position = last?.position == null ? 0 : Number(last.position) + 1;
        if (position >= STYLIST_LOOKS_MAX) throw new StylistSetFull();
        const look = await trx
          .insertInto('stylistLooks')
          .values({ setId: set.id, userId: set.userId, position })
          .returning('id')
          .executeTakeFirstOrThrow();
        return { userId: set.userId, lookId: look.id };
      });
      if (!added) return null;
      await audit(actor, 'stylist.look.add', {
        userId: added.userId,
        table: 'stylist_looks',
        id: added.lookId,
      });
      return added.lookId;
    },

    // Sends looks of an open set (plan §5.5): the looks Liberty ticked, one, two or three (Annie,
    // 11 Dec), land in her Suggested as Robes' own, named, drawn, worn and tagged as she left them.
    // The set stays open (Annie, 15 Dec 2026: she keeps sending): each look sent stays on the
    // workbench as the record, and the others can be sent later. One transaction: every ticked look
    // is ready or nothing is written (StylistSetNotReady names what each still needs). Null when
    // there's no set or a look named isn't one of its own; StylistSetClosed when the set is stood
    // down or a look ticked was sent already. Her new looks' ids, in order.
    async send(
      actor: AdminActor,
      setId: string,
      lookIds: readonly string[],
    ): Promise<string[] | null> {
      await authorise(actor);
      const sent = await db.transaction().execute(async (trx) => {
        // Serialises two sends of one set: the second waits, then finds it sent.
        const set = await trx
          .selectFrom('stylistSets')
          .selectAll()
          .where('id', '=', setId)
          .forUpdate()
          .executeTakeFirst();
        if (!set) return null;
        if (set.status !== 'open') throw new StylistSetClosed();
        // The member the set is for, read from the locked row: never from the request.
        const userId = set.userId as UserId;
        const wanted = [...new Set(lookIds)];
        if (wanted.length === 0) return null;
        const looks = await trx
          .selectFrom('stylistLooks')
          .selectAll()
          .where('setId', '=', set.id)
          .where('userId', '=', userId)
          .where('id', 'in', wanted)
          .orderBy('position')
          .execute();
        if (looks.length !== wanted.length) return null;
        // A look goes once: a second send would give her the same look twice.
        if (looks.some((l) => l.sentLookId)) throw new StylistSetClosed();
        const racks = looks.map((l) => rackOf(l));
        const ids = [...new Set(racks.flatMap((r) => r.pieces.map((p) => p.pieceId)))];
        const owned = ids.length
          ? await trx
              .selectFrom('wardrobeItems')
              .select('id')
              .where('userId', '=', userId)
              .where('id', 'in', ids)
              .where('deletedAt', 'is', null)
              .execute()
          : [];
        const hers = new Set(owned.map((r) => r.id));
        const notReady = looks.flatMap((l, i) => {
          const rack = racks[i] ?? { pieces: [], proposals: [] };
          const reasons: StylistNotReadyReason[] = [];
          if (!l.name.trim()) reasons.push('name');
          if (rack.pieces.length + rack.proposals.length === 0) reasons.push('pieces');
          // A piece she has deleted since would leave the picture showing what she no longer has.
          if (rack.pieces.some((p) => !hers.has(p.pieceId))) reasons.push('deleted');
          if (!l.frameAssetId || l.renderStatus !== 'ready' || l.frameKey !== stylistFrameKey(l)) {
            reasons.push('picture');
          }
          return reasons.length ? [{ position: l.position, reasons }] : [];
        });
        if (notReady.length) throw new StylistSetNotReady(notReady);
        // The record her looks carry as their set, as a generation's do (looks.set_id).
        const record = await trx
          .insertInto('artifacts')
          .values({
            userId,
            type: 'idea',
            title: '',
            // `set` marks it a suggested-look set, as Robes' own are, so it is never read as an
            // idea she browses (ideas.ts); `source` keeps it out of the notifier.
            data: JSON.stringify({
              set: true,
              source: 'stylist',
              mode: 'piece',
              prompt: null,
              anchor: null,
              images: [],
            }),
            expiresAt: null,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        const sentIds: string[] = [];
        for (const [i, l] of looks.entries()) {
          const rack = racks[i] ?? { pieces: [], proposals: [] };
          const key = stylistFrameKey(l);
          // Every piece to find (from the Shop or Liberty's own) goes to her wishlist as it lands,
          // as a Shop tick does (Annie, 11 Dec); a wish of hers already is one. Only on Send, so a
          // set stood down leaves nothing in her account.
          // A piece picked from her wishlist is a wish already: it lands marked so, never filed twice.
          const marked = rack.proposals.map((p) =>
            typeof p.wishlistItemId === 'string' ? { ...p, wishlisted: true } : p,
          );
          const proposals = (await fileProposals(trx, userId, marked)) ?? marked;
          const row = await trx
            .insertInto('looks')
            .values({
              userId,
              name: l.name.trim(),
              // Liberty named it: it is offered as hers to keep, never renamed on save (S3).
              nameProvisional: false,
              note: l.note,
              source: 'stylist',
              status: 'suggested',
              setId: record.id,
              // Its place in this send (a set record holds three at most, looks.set_index).
              setIndex: i,
              seasons: l.seasons,
              proposals: proposals.length ? JSON.stringify(proposals) : null,
              // The drawing she sees is the one Liberty approved, keyed as a frame Robes drew.
              frameAssetId: l.frameAssetId,
              frameKey: key,
              renderKey: `frame:${key}`,
              renderStatus: 'ready',
              stoodOn: l.stoodOn,
              stoodOnCell: l.stoodOnCell,
              // How each piece is worn, as she drew it: her redraws keep it.
              styling: Object.keys(stylingOf(l)).length ? JSON.stringify(stylingOf(l)) : null,
              // The first look first in her Lookbook: newest first, so it is a second newer.
              createdAt: sql`now() - make_interval(secs => ${i})`,
            })
            .returning('id')
            .executeTakeFirstOrThrow();
          // A look of pieces to find alone has none of hers (Annie, 11 Dec).
          if (rack.pieces.length) {
            await trx
              .insertInto('lookPieces')
              .values(
                rack.pieces.map((p, position) => ({
                  lookId: row.id,
                  userId,
                  wardrobeItemId: p.pieceId,
                  role: p.role,
                  position,
                })),
              )
              .execute();
          }
          // Her own tags, as seeds land them; one she deleted since stays deleted.
          if (l.tags.length) {
            const tags = await trx
              .selectFrom('tags')
              .select('id')
              .where('userId', '=', userId)
              .where('kind', '=', 'wear_for')
              .where('deletedAt', 'is', null)
              .where(
                sql<string>`slug`,
                'in',
                l.tags.map((t) => sql<string>`private.tag_slug(${t})`),
              )
              .execute();
            if (tags.length) {
              await trx
                .insertInto('tagLooks')
                .values(
                  tags.map((t) => ({ userId, lookId: row.id, tagId: t.id, source: 'inferred' })),
                )
                .onConflict((oc) => oc.columns(['tagId', 'lookId']).doNothing())
                .execute();
            }
          }
          await trx
            .updateTable('stylistLooks')
            .set({ sentLookId: row.id })
            .where('id', '=', l.id)
            .where('userId', '=', userId)
            .execute();
          sentIds.push(row.id);
        }
        // The last send, on a set that stays open.
        await trx
          .updateTable('stylistSets')
          .set({ sentAt: sql`now()`, sentSetId: record.id })
          .where('id', '=', set.id)
          .where('userId', '=', userId)
          .execute();
        return { userId, lookIds: sentIds };
      });
      if (!sent) return null;
      await audit(actor, 'stylist.send', {
        userId: sent.userId,
        table: 'stylist_sets',
        id: setId,
        detail: { looks: sent.lookIds },
      });
      return sent.lookIds;
    },

    // Stands an open set down. Its looks stay as the record; the account can be claimed again.
    // False when the set isn't open (sent or already abandoned) or doesn't exist.
    async abandon(actor: AdminActor, setId: string): Promise<boolean> {
      await authorise(actor);
      const row = await db
        .updateTable('stylistSets')
        .set({ status: 'abandoned' })
        .where('id', '=', setId)
        .where('status', '=', 'open')
        .returning('userId')
        .executeTakeFirst();
      if (!row) return false;
      await audit(actor, 'stylist.abandon', {
        userId: row.userId,
        table: 'stylist_sets',
        id: setId,
      });
      return true;
    },
  };
}

// Worker side of a stylist's drawing (look_render, target 'stylist'): scoped by the job owner's
// id (the account the look is for), addressed by the look's id; never exposed to routes.
export function stylistFramesRepo(db: Db) {
  return {
    // The look as it stands, its pieces as a drawing reads them (in rack order, hers and not
    // deleted), and whether she has said yes to Google Gemini reading her photos: this drawing is
    // not one she started, so it waits on that yes as an upload does. Undefined unless the look's
    // set is still open.
    async look(userId: UserId, lookId: string) {
      const look = await db
        .selectFrom('stylistLooks as l')
        .innerJoin('stylistSets as s', (j) =>
          j.onRef('s.id', '=', 'l.setId').onRef('s.userId', '=', 'l.userId'),
        )
        .select([
          'l.id',
          'l.name',
          'l.note',
          'l.position',
          'l.pieces',
          'l.proposals',
          'l.styling',
          'l.renderKey',
        ])
        .where('l.userId', '=', userId)
        .where('l.id', '=', lookId)
        .where('s.status', '=', 'open')
        .executeTakeFirst();
      if (!look) return undefined;
      const rack = rackOf(look);
      const ids = rack.pieces.map((p) => p.pieceId);
      const rows = ids.length
        ? await db
            .selectFrom('wardrobeItems as w')
            .leftJoin('assets as a', (j) =>
              j.onRef('a.id', '=', 'w.imageAssetId').onRef('a.userId', '=', 'w.userId'),
            )
            .select(RACK_PIECE_COLUMNS)
            .where('w.userId', '=', userId)
            .where('w.id', 'in', ids)
            .where('w.deletedAt', 'is', null)
            .execute()
        : [];
      const byId = new Map(rows.map((r) => [r.id, r]));
      const pieces = rack.pieces.flatMap((p) => {
        const row = byId.get(p.pieceId);
        return row ? [{ ...row, role: p.role }] : [];
      });
      const consent = await db
        .selectFrom('consents')
        .select('granted')
        .where('userId', '=', userId)
        .where('kind', '=', 'ai_processing')
        .orderBy('createdAt', 'desc')
        .limit(1)
        .executeTakeFirst();
      return {
        look,
        pieces,
        styling: stylingOf(look),
        aiProcessing: consent?.granted === true,
      };
    },

    // Lands a drawing only while the look still wants the rack it was drawn for, its set is still
    // open, and (drawn on her twin) she still has one. False when it didn't land.
    async setFrame(
      userId: UserId,
      lookId: string,
      key: string,
      assetId: string,
      stoodOn: 'twin' | 'cell' | 'robes' | null,
      stoodOnCell: string | null,
    ): Promise<boolean> {
      const res = await db
        .updateTable('stylistLooks')
        .set({
          frameAssetId: assetId,
          frameKey: key,
          renderStatus: 'ready',
          renderClaimedAt: null,
          stoodOn,
          stoodOnCell: stoodOn === 'twin' ? null : stoodOnCell,
        })
        .where('userId', '=', userId)
        .where('id', '=', lookId)
        .where('renderKey', '=', `frame:${key}`)
        .where(({ exists, selectFrom }) =>
          exists(
            selectFrom('stylistSets as s')
              .select('s.id')
              .whereRef('s.id', '=', 'stylistLooks.setId')
              .where('s.userId', '=', userId)
              .where('s.status', '=', 'open'),
          ),
        )
        .$if(stoodOn === 'twin', (q) =>
          q.where(({ exists, selectFrom }) =>
            exists(
              selectFrom('avatars')
                .select('avatars.userId')
                .where('avatars.userId', '=', userId)
                .where('avatars.twinAssetId', 'is not', null),
            ),
          ),
        )
        .executeTakeFirst();
      return res.numUpdatedRows > 0n;
    },

    async failFrame(userId: UserId, lookId: string, key: string): Promise<void> {
      await db
        .updateTable('stylistLooks')
        .set({ renderStatus: 'failed', renderClaimedAt: null })
        .where('userId', '=', userId)
        .where('id', '=', lookId)
        .where('renderKey', '=', `frame:${key}`)
        .where('renderStatus', '=', 'pending')
        .execute();
    },
  };
}
