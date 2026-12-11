import 'server-only';
import { ApiError } from '@robes/api';
import {
  type PatchStylistLookInput,
  Proposal,
  type SendStylistSetInput,
  type ShopResults,
  StylistBench,
  type StylistClaim,
  type StylistFrameOutput,
  StylistLook,
  StylistMembers,
  StylistStyle,
} from '@robes/contracts';
import { drawerOrder } from '@robes/core/filters';
import { proposalOf } from '@robes/core/looks';
import { styleTypesOf } from '@robes/core/style-dna';
import {
  type AdminActor,
  NotAdmin,
  NotHerPiece,
  NotHerTag,
  StylistLookEmpty,
  StylistSetClosed,
  StylistSetNotReady,
  StylistSetSent,
  StylistSetTaken,
  stylistFrameKey,
  verifiedUserId,
} from '@robes/db';
import { signedRenditions } from './asset-urls';
import { repos } from './db';
import { createAndEnqueueJob } from './jobs';
import { mediaDelivery } from './media';
import { searchShop } from './shop';

// The styling workbench (plan 2026-12-10-stylist-first-looks, §5–6). The repository re-checks the
// actor's role and audits every read and write; this module shapes what leaves the server.

const iso = (d: Date): string => d.toISOString();

// The repo's refusals as the API's: a role miss is a 403, a closed or held set a conflict, a
// piece that isn't hers bad input.
async function staff<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof NotAdmin) throw new ApiError('forbidden');
    if (err instanceof StylistSetTaken || err instanceof StylistSetSent) {
      throw new ApiError('conflict');
    }
    if (err instanceof StylistSetClosed) throw new ApiError('conflict');
    if (err instanceof NotHerPiece) {
      throw new ApiError('invalid_input', { details: { pieceIds: err.pieceIds } });
    }
    if (err instanceof NotHerTag) {
      throw new ApiError('invalid_input', { details: { tags: err.labels } });
    }
    if (err instanceof StylistLookEmpty) throw new ApiError('invalid_input');
    // Which looks still need what, so the workbench can say (§5.5).
    if (err instanceof StylistSetNotReady) {
      throw new ApiError('invalid_input', { details: { looks: err.looks } });
    }
    throw err;
  }
}

type Photo = { id: string; status: string; renditions: unknown } | null;

// Her photo signed for the page (private media, rule 9a): the narrowest rendition at least `width`
// wide, else the widest there is.
async function picture(userId: string, a: unknown, width = 0): Promise<string | null> {
  if (!a) return null;
  const { renditions } = await signedRenditions(mediaDelivery, userId, a as NonNullable<Photo>);
  const sorted = [...renditions].sort((x, y) => x.width - y.width);
  return (sorted.find((r) => r.width >= width) ?? sorted.at(-1))?.webp ?? null;
}

const modelOf = (twinAssetId: string | null): 'twin' | 'robes' => (twinAssetId ? 'twin' : 'robes');

// Stored proposals were written through the contract; one that no longer reads is left out.
const proposalsOf = (raw: unknown) =>
  (Array.isArray(raw) ? raw : []).flatMap((p) => {
    const r = Proposal.safeParse(p);
    return r.success ? [r.data] : [];
  });

type LookRow = NonNullable<Awaited<ReturnType<typeof repos.stylist.patchLook>>>;

async function lookOut(row: LookRow): Promise<StylistLook> {
  return StylistLook.parse({
    id: row.id,
    position: row.position,
    name: row.name,
    note: row.note,
    pieces: Array.isArray(row.pieces) ? row.pieces : [],
    proposals: proposalsOf(row.proposals),
    tags: row.tags,
    seasons: row.seasons,
    frame: {
      image: await picture(row.userId, row.frame, 480),
      status: row.renderStatus,
      stale: Boolean(row.frameAssetId) && row.frameKey !== stylistFrameKey(row),
      model: row.stoodOn ? (row.stoodOn === 'twin' ? 'twin' : 'robes') : null,
    },
    sent: row.sentLookId !== null,
  });
}

export async function members(actor: AdminActor): Promise<StylistMembers> {
  const rows = await staff(() => repos.stylist.members(actor));
  return StylistMembers.parse({
    items: rows.map((r) => ({
      id: r.id,
      name: r.firstName,
      pieces: r.pieces,
      looks: r.looks,
      inspiration: r.inspiration,
      model: modelOf(r.twinAssetId),
      signedUpAt: iso(r.createdAt),
      set: r.setId
        ? { id: r.setId, holder: r.claimedByName, mine: r.claimedBy === actor.admin }
        : null,
    })),
  });
}

export async function claim(actor: AdminActor, userId: string): Promise<StylistClaim> {
  const set = await staff(() => repos.stylist.claim(actor, userId));
  if (!set) throw new ApiError('not_found');
  return { setId: set.id };
}

export async function style(actor: AdminActor, userId: string): Promise<StylistStyle> {
  const r = await staff(() => repos.stylist.style(actor, userId));
  if (!r) throw new ApiError('not_found');
  const p = r.profile;
  const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
  return StylistStyle.parse({
    member: { id: userId, name: p?.firstName ?? null },
    dna: {
      styleTypes: styleTypesOf(p?.styleArchetypes ?? [], p?.genderIdentity),
      styleIcons: p?.styleIcons ?? [],
      brands: p?.styleBrands ?? [],
      homeCity: p?.homeCity ?? null,
      currency: p?.currency ?? null,
      investmentLevel: p?.investmentLevel ?? null,
      gender: p?.genderIdentity ?? null,
      heightCm: num(p?.heightCm),
      sizeUk: num(p?.sizeUk),
      shoeUk: num(p?.shoeUk),
      season: r.colouring?.season ?? null,
      undertone: r.colouring?.undertone ?? null,
      contrast: r.colouring?.contrast ?? null,
    },
    brief: r.brief,
    // Her inspiration is shown large (§5.3); everything else as a thumb.
    inspiration: await Promise.all(
      r.inspiration.map(async (l) => ({
        id: l.id,
        name: l.name,
        createdAt: iso(l.createdAt),
        image: await picture(userId, l.image, 640),
        pieces: l.pieces,
      })),
    ),
    kept: await Promise.all(
      r.kept.map(async (l) => ({
        id: l.id,
        name: l.name,
        source: l.source,
        createdAt: iso(l.createdAt),
        image: await picture(userId, l.image),
        pieces: l.pieces,
        wears: l.wears,
        lastWornOn: l.lastWornOn,
      })),
    ),
    wears: r.wears.map((w) => ({ id: w.id, wornOn: w.wornOn, look: w.lookName, pieces: w.pieces })),
    suggestions: await Promise.all(
      r.suggestions.map(async (l) => ({
        id: l.id,
        name: l.name,
        createdAt: iso(l.createdAt),
        image: await picture(userId, l.image),
        verdict: l.verdict,
      })),
    ),
    verdicts: r.memory.map((m) => ({
      id: m.id,
      subject: m.subject,
      body: m.body,
      liked: m.verdict === 1,
      createdAt: iso(m.createdAt),
    })),
  });
}

export async function bench(actor: AdminActor, setId: string): Promise<StylistBench> {
  const r = await staff(() => repos.stylist.bench(actor, setId));
  if (!r) throw new ApiError('not_found');
  const userId = r.set.userId;
  return StylistBench.parse({
    set: {
      id: r.set.id,
      status: r.set.status,
      sentAt: r.set.sentAt ? iso(r.set.sentAt) : null,
      mine: r.set.claimedBy === actor.admin,
    },
    member: { id: userId, name: r.member.firstName, model: modelOf(r.member.twinAssetId) },
    tags: drawerOrder(
      r.tags.map((t) => ({ label: t.label, isSeed: t.isSeed, createdAt: iso(t.createdAt) })),
    ).map((t) => t.label),
    looks: await Promise.all(r.looks.map(lookOut)),
    pieces: await Promise.all(
      r.pieces.map(async (p) => ({
        id: p.id,
        label: p.label,
        category: p.category,
        color: p.color,
        brand: p.brand,
        favourite: p.heroPosition !== null,
        wears: p.wears,
        image: (await picture(userId, p.image)) ?? p.pictureUrl,
      })),
    ),
    wishlist: await Promise.all(
      r.wishlist.map(async (w) => ({
        id: w.id,
        label: w.label,
        category: w.category,
        color: w.color,
        brand: w.brand,
        price: w.price === null ? null : `${w.price}${w.currency ? ` ${w.currency}` : ''}`,
        url: w.sourceUrl,
        image: (await picture(userId, w.image)) ?? w.pictureUrl,
      })),
    ),
  });
}

export async function updateLook(
  actor: AdminActor,
  lookId: string,
  input: PatchStylistLookInput,
): Promise<StylistLook> {
  const row = await staff(() =>
    repos.stylist.patchLook(actor, lookId, {
      ...input,
      // Each piece to find is built as Robes builds its own (S4), keyed when it's new.
      ...(input.proposals
        ? { proposals: input.proposals.map((p) => ({ ...proposalOf(p, p.key) })) }
        : {}),
    }),
  );
  if (!row) throw new ApiError('not_found');
  return lookOut(row);
}

// "Draw on her" (§5.4): claims the rack, then queues look_render (target 'stylist') as her job,
// since the drawing is of her and lands on her media. It spends no quota of hers (S7); its cost
// is ledgered under its own feature. Nothing started gives the claim back.
export async function drawLook(actor: AdminActor, lookId: string): Promise<StylistFrameOutput> {
  const claimed = await staff(() => repos.stylist.claimFrame(actor, lookId));
  if (!claimed) throw new ApiError('not_found');
  if (!claimed.claimed) return { status: claimed.status };
  try {
    if (await repos.capacity.isExhausted(['gemini-image', 'gemini-image-lite'])) {
      throw new ApiError('capacity');
    }
    // Her id as the look's row holds it, never as the request said.
    const started = await createAndEnqueueJob(verifiedUserId(claimed.userId), {
      kind: 'look_render',
      input: { target: 'stylist', stylistLookId: lookId, frameKey: claimed.frameKey },
    });
    await repos.stylist.frameJob(actor, lookId, claimed.frameKey, started.jobId);
    return { status: 'pending' };
  } catch (err) {
    await repos.stylist.releaseFrame(actor, lookId, claimed.frameKey);
    throw err;
  }
}

// The Shop for her (§5.2): her market, wearer, level and brands, read from her profile.
export async function shopFor(actor: AdminActor, setId: string, q: string): Promise<ShopResults> {
  const userId = await staff(() => repos.stylist.shopFor(actor, setId));
  if (!userId) throw new ApiError('not_found');
  return searchShop(verifiedUserId(userId), q);
}

// Send (§5.5): the looks ticked land in her Suggested, signed Robes; the workbench reads as sent.
// No bell, push or email: outreach is by hand (Annie, 10 Dec).
export async function send(
  actor: AdminActor,
  setId: string,
  input: SendStylistSetInput,
): Promise<StylistBench> {
  const sent = await staff(() => repos.stylist.send(actor, setId, input.lookIds));
  if (!sent) throw new ApiError('not_found');
  return bench(actor, setId);
}

export async function abandon(actor: AdminActor, setId: string): Promise<{ ok: true }> {
  if (!(await staff(() => repos.stylist.abandon(actor, setId)))) throw new ApiError('not_found');
  return { ok: true };
}
