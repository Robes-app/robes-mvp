import 'server-only';
import { ApiError } from '@robes/api';
import {
  type CreateUploadOutput,
  type PatchStylistLookInput,
  Proposal,
  type SendStylistSetInput,
  type ShopResults,
  StylistBench,
  type StylistClaim,
  type StylistFrameOutput,
  type StylistLinkInput,
  StylistLinkPiece,
  type StylistLinkStarted,
  StylistLook,
  StylistMembers,
  StylistPhoto,
  type StylistPhotoInput,
  StylistSent,
  StylistStyle,
} from '@robes/contracts';
import { drawerOrder } from '@robes/core/filters';
import { pieceName } from '@robes/core/inbox';
import { proposalOf } from '@robes/core/looks';
import { styleTypesOf } from '@robes/core/style-dna';
import { categoryFromWords } from '@robes/core/taxonomy';
import {
  type AdminActor,
  heldItems,
  lineFields,
  NotAdmin,
  NotHerPiece,
  NotHerTag,
  StylistLookEmpty,
  StylistSetClosed,
  StylistSetFull,
  StylistSetNotReady,
  stylingOf,
  stylistFrameKey,
  type UserId,
  verifiedUserId,
} from '@robes/db';
import { mediaKeys } from '@robes/media';
import { signedRenditions } from './asset-urls';
import { repos } from './db';
import { fetcherTransport } from './imports';
import { createAndEnqueueJob } from './jobs';
import { mediaDelivery } from './media';
import { searchShop } from './shop';
import { uploadDeps } from './upload-deps';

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
    if (err instanceof StylistSetFull) throw new ApiError('conflict');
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

type LookRow = NonNullable<Awaited<ReturnType<typeof repos.stylist.patchLook>>> & {
  her?: 'suggested' | 'saved' | 'deleted' | null;
};

// The photos on its pieces to find, signed (rule 9a); one still rendering or gone is left out.
async function stillsOf(userId: string, proposals: readonly Proposal[]) {
  const ids = proposals.flatMap((p) => (p.stillAssetId ? [p.stillAssetId] : []));
  if (!ids.length) return {};
  const assets = await repos.assets.getManyForUser(verifiedUserId(userId), ids);
  const signed = await Promise.all(
    assets.map(async (a) => [a.id, await picture(userId, a, 240)] as const),
  );
  return Object.fromEntries(signed.filter((e): e is [string, string] => e[1] !== null));
}

async function lookOut(row: LookRow): Promise<StylistLook> {
  const proposals = proposalsOf(row.proposals);
  return StylistLook.parse({
    id: row.id,
    position: row.position,
    name: row.name,
    note: row.note,
    pieces: Array.isArray(row.pieces) ? row.pieces : [],
    proposals,
    styling: stylingOf(row),
    tags: row.tags,
    seasons: row.seasons,
    frame: {
      image: await picture(row.userId, row.frame, 480),
      status: row.renderStatus,
      stale: Boolean(row.frameAssetId) && row.frameKey !== stylistFrameKey(row),
      model: row.stoodOn ? (row.stoodOn === 'twin' ? 'twin' : 'robes') : null,
    },
    sent: row.sentLookId !== null,
    her: row.her ?? null,
    stills: await stillsOf(row.userId, proposals),
  });
}

export async function members(actor: AdminActor): Promise<StylistMembers> {
  const rows = await staff(() => repos.stylist.members(actor));
  return StylistMembers.parse({
    items: rows.map((r) => ({
      id: r.id,
      email: r.email,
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

export async function sentSets(actor: AdminActor): Promise<StylistSent> {
  const rows = await staff(() => repos.stylist.sentSets(actor));
  return StylistSent.parse({
    items: rows.map((r) => ({
      setId: r.id,
      member: { id: r.userId, email: r.email, name: r.firstName },
      sentAt: r.sentAt ? iso(r.sentAt) : null,
      by: r.sentByName,
      looks: r.looks,
      saved: r.saved,
      deleted: r.deleted,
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
        ? {
            proposals: input.proposals.map((p) => ({
              ...proposalOf(p, p.key),
              ...(p.stillAssetId ? { stillAssetId: p.stillAssetId } : {}),
            })),
          }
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
    // Her pieces go to Google Gemini to be drawn: only on her yes, as everything of hers is.
    if ((await repos.consents.current(verifiedUserId(claimed.userId))).ai_processing !== true) {
      throw new ApiError('forbidden', {
        details: { reason: 'consent_required', consent: 'ai_processing' },
      });
    }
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

// Send (§5.5): the looks ticked land in her Suggested, signed Robes; they read as sent on the
// workbench, which stays open for more (Annie, 15 Dec 2026). Nothing is sent to her from here: the
// notify tick tells her of her first set, as Liberty, by email and push (`liberty_ready`, Annie
// 15 Dec 2026; supersedes outreach by hand, 10 Dec).
export async function send(
  actor: AdminActor,
  setId: string,
  input: SendStylistSetInput,
): Promise<StylistBench> {
  const sent = await staff(() => repos.stylist.send(actor, setId, input.lookIds));
  if (!sent) throw new ApiError('not_found');
  return bench(actor, setId);
}

// Another look to style for her, after the last (Annie, 15 Dec 2026).
export async function addLook(actor: AdminActor, setId: string): Promise<StylistBench> {
  if (!(await staff(() => repos.stylist.addLook(actor, setId)))) throw new ApiError('not_found');
  return bench(actor, setId);
}

export async function abandon(actor: AdminActor, setId: string): Promise<{ ok: true }> {
  if (!(await staff(() => repos.stylist.abandon(actor, setId)))) throw new ApiError('not_found');
  return { ok: true };
}

// Add to wishlist by photo or pasted link, as she adds one (Annie, 11 Dec). Each is hers to read
// only on her yes to photo reading (App Store 5.1.2(i)), as her own photo is; neither spends her
// quota (S7). Nothing reaches her wishlist until a look carrying it is sent.
async function adding(actor: AdminActor, setId: string, how: 'photo' | 'link'): Promise<UserId> {
  const userId = await staff(() => repos.stylist.addFor(actor, setId, how));
  if (!userId) throw new ApiError('not_found');
  if ((await repos.consents.current(userId)).ai_processing !== true) {
    throw new ApiError('forbidden', {
      details: { reason: 'consent_required', consent: 'ai_processing' },
    });
  }
  return userId;
}

// A photo for her wishlist: stored in her account as a wish's photo is (kind `wishlist`), the
// bytes going straight to storage on the presigned URL (SEC-20).
export async function startPhoto(
  actor: AdminActor,
  setId: string,
  input: StylistPhotoInput,
): Promise<CreateUploadOutput> {
  const userId = await adding(actor, setId, 'photo');
  const asset = await repos.assets.createPending(userId, { kind: 'wishlist', ...input });
  const upload = await uploadDeps.storage.presignPut(mediaKeys.original(userId, asset.id), input);
  return { assetId: asset.id, upload: { ...upload, expiresAt: upload.expiresAt.toISOString() } };
}

type PhotoRow = NonNullable<Awaited<ReturnType<typeof repos.stylist.photo>>>;

async function photoOut(row: PhotoRow): Promise<StylistPhoto> {
  return StylistPhoto.parse({
    assetId: row.id,
    status: row.status === 'ready' || row.status === 'failed' ? row.status : 'pending',
    image: await picture(row.userId, row, 240),
  });
}

async function ownPhoto(actor: AdminActor, setId: string, assetId: string): Promise<PhotoRow> {
  const row = await staff(() => repos.stylist.photo(actor, setId, assetId));
  if (!row) throw new ApiError('not_found');
  return row;
}

// After the PUT: the photo is in storage and on its way to its renditions.
export async function completePhoto(
  actor: AdminActor,
  setId: string,
  assetId: string,
): Promise<StylistPhoto> {
  const row = await ownPhoto(actor, setId, assetId);
  if (row.status === 'pending') {
    const key = mediaKeys.original(row.userId, row.id);
    if (!(await uploadDeps.storage.head(key))) throw new ApiError('conflict');
    uploadDeps.onUploaded?.(key);
  }
  return photoOut(row);
}

export async function photo(
  actor: AdminActor,
  setId: string,
  assetId: string,
): Promise<StylistPhoto> {
  return photoOut(await ownPhoto(actor, setId, assetId));
}

// A pasted link, read as hers is: the isolated fetcher reads the page (SEC-40) into an entry held
// where she never sees it (links never show in her Inbox), its photo read after. The job names
// the set, so only this workbench reads it back.
export async function startLink(
  actor: AdminActor,
  setId: string,
  input: StylistLinkInput,
): Promise<StylistLinkStarted> {
  const userId = await adding(actor, setId, 'link');
  const { jobId } = await createAndEnqueueJob(
    userId,
    { kind: 'link_import', input: { url: input.url, as: 'wishlist', stylistSetId: setId } },
    undefined,
    fetcherTransport(input.url),
  );
  return { jobId };
}

const money = (price: number | null | undefined, currency: string | null | undefined) =>
  price == null
    ? null
    : `${currency === 'GBP' ? '£' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : ''}${price}${
        currency && !['GBP', 'USD', 'EUR'].includes(currency) ? ` ${currency}` : ''
      }`;

export async function linkPiece(
  actor: AdminActor,
  setId: string,
  jobId: string,
): Promise<StylistLinkPiece> {
  const job = await staff(() => repos.stylist.link(actor, setId, jobId));
  if (!job) throw new ApiError('not_found');
  if (job.status === 'failed' || job.status === 'cancelled') {
    return { status: 'failed', piece: null };
  }
  const row = job.inboxId ? await repos.inbox.getHeld(job.userId, job.inboxId) : undefined;
  const item = row ? heldItems(row.items)[0] : undefined;
  if (!item) return { status: job.status === 'succeeded' ? 'failed' : 'working', piece: null };
  const fields = lineFields(item);
  const still = item.imageAssetId
    ? (await repos.assets.getManyForUser(job.userId, [item.imageAssetId]))[0]
    : undefined;
  return StylistLinkPiece.parse({
    status: 'ready',
    piece: {
      name: pieceName({ label: item.label, brand: item.brand, ...fields }),
      brand: item.brand ?? null,
      // In the words a piece to find is filed under (Tops, Shoes…).
      category: categoryFromWords(fields.categoryL2 ?? '', item.label),
      color: fields.color,
      price: money(item.price, item.currency),
      url: item.sourceUrl ?? null,
      assetId: still && still.status !== 'deleted' ? still.id : null,
      image: still ? await picture(job.userId, still, 240) : null,
      reading: item.photo === 'reading' || (still !== undefined && still.status === 'pending'),
    },
  });
}
