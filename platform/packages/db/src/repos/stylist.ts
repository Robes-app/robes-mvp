import { isIP } from 'node:net';
import type { Season } from '@robes/core/taxonomy';
import type { Selectable } from 'kysely';
import type { Db } from '../client';
import type { StylistLooks, StylistSets } from '../database.types';
import {
  NotAdmin,
  NotHerPiece,
  StylistSetClosed,
  StylistSetSent,
  StylistSetTaken,
} from '../errors';
import type { AdminActor } from './admin-reads';
import type { LookRole } from './looks';

// Stylist first looks (plan 2026-12-10-stylist-first-looks): Liberty claims an account, builds its
// three looks here and, later, sends them as suggestions. These rows are never her looks (S1).
//
// Staff-side, like adminReads: every method re-checks the actor's role before touching data and
// audits what it read or changed, so a wiring mistake in a route can't leak or silently write.
// Every query is scoped by the account's id, taken from the set row, never from the request.

// Who may work the styling workbench: the stylist, and admins.
const STYLING_ROLES = new Set(['admin', 'stylist']);
// A set holds three looks (positions 0, 1, 2), made empty with the claim.
export const STYLIST_SET_SIZE = 3;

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
  tags?: readonly string[];
  seasons?: readonly Season[];
}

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
    subject: { userId: string; table: string; id: string; detail?: Record<string, unknown> },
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

  return {
    // Opens the account's set and its three empty looks, claimed by the actor. Claiming a set the
    // actor already holds returns it. Another stylist's open set is refused (StylistSetTaken), and
    // so is an account that has had its set (StylistSetSent, S9). Null when there's no account.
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
        const had = await trx
          .selectFrom('stylistSets')
          .selectAll()
          .where('userId', '=', userId)
          .where('status', 'in', ['open', 'sent'])
          .orderBy('createdAt', 'desc')
          .execute();
        if (had.some((s) => s.status === 'sent')) throw new StylistSetSent();
        const open = had.find((s) => s.status === 'open');
        if (open) {
          if (open.claimedBy !== actor.admin) throw new StylistSetTaken(open.claimedBy);
          return { set: open, created: false };
        }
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
        // An open set before a sent one: at most one of each (stylist_sets_one_open, S9).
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

    // Changes one look of an open set. Her pieces must be hers and still in her wardrobe
    // (NotHerPiece names the rest); a piece twice keeps its first row. Null when there's no look.
    async patchLook(
      actor: AdminActor,
      lookId: string,
      patch: StylistLookPatch,
    ): Promise<StylistLook | null> {
      await authorise(actor);
      const look = await db
        .selectFrom('stylistLooks as l')
        .innerJoin('stylistSets as s', (j) =>
          j.onRef('s.id', '=', 'l.setId').onRef('s.userId', '=', 'l.userId'),
        )
        .select(['l.id', 'l.userId', 's.status'])
        .where('l.id', '=', lookId)
        .executeTakeFirst();
      if (!look) return null;
      if (look.status !== 'open') throw new StylistSetClosed();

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

      const row = await db
        .updateTable('stylistLooks')
        .set({
          ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
          ...(patch.note !== undefined ? { note: patch.note?.trim() || null } : {}),
          ...(pieces ? { pieces: JSON.stringify(pieces) } : {}),
          ...(patch.proposals ? { proposals: JSON.stringify(patch.proposals) } : {}),
          ...(patch.tags ? { tags: [...new Set(patch.tags.map((t) => t.trim()))] } : {}),
          ...(patch.seasons ? { seasons: [...new Set(patch.seasons)] } : {}),
        })
        .where('id', '=', lookId)
        .where('userId', '=', look.userId)
        .returningAll()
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
