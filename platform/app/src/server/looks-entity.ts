import 'server-only';
import { ApiError } from '@robes/api';
import { Edits, Look, LookRole, LookStatus, Styling } from '@robes/contracts';
import { looks as copy } from '@robes/copy';
import { renderModelOf, standKey, stoodOnOf } from '@robes/core/avatar';
import { frameKey, robesLookName } from '@robes/core/looks';
import { LookPiecesNotFound, type UserId } from '@robes/db';
import { toImage } from './asset-urls';
import { repos } from './db';
import { mediaDelivery } from './media';
import { rackHash } from './render-key';
import { proposalsOf } from './stored-proposals';
import { toPieces } from './wardrobe';

// A stylist's looks are signed Robes too (plan 2026-12-10-stylist-first-looks, S2).
const ROBES_SOURCES = new Set(['generated', 'today', 'travel', 'seed', 'stylist']);

type LookRow = NonNullable<Awaited<ReturnType<typeof repos.looks.get>>>;

const CLAIM_MS = 10 * 60_000;

export async function toLooks(userId: UserId, rows: LookRow[], now = Date.now()): Promise<Look[]> {
  const ids = rows.map((r) => r.id);
  const imageRows = await repos.looks.imagesFor(userId, ids);
  const renderIds = rows.flatMap((r) => {
    const ids = [r.frameAssetId, r.renderAssetId, r.photoAssetId];
    // The crops of pieces found in her photograph and not filed yet (Capture PRD 1c.6).
    for (const p of proposalsOf(r.proposals)) {
      if (p.capture) ids.push(p.capture.cropAssetId);
      if (p.stillAssetId) ids.push(p.stillAssetId);
    }
    return ids.filter((id): id is string => id !== null);
  });
  for (const r of imageRows) renderIds.push(r.assetId);
  const anchorIds = [...new Set(rows.flatMap((r) => (r.anchorPieceId ? [r.anchorPieceId] : [])))];
  const [pieceRows, stats, pinRows, renders, anchorRows, tags, modelRow] = await Promise.all([
    repos.looks.piecesFor(userId, ids),
    repos.looks.wearStats(userId, ids),
    repos.looks.pinnedDays(userId, ids),
    repos.assets.getManyForUser(userId, renderIds),
    Promise.all(anchorIds.map((id) => repos.wardrobe.get(userId, id))),
    repos.looks.tagsFor(userId, ids),
    repos.model.get(userId),
  ]);
  // The model a new picture of her look would stand on.
  const currentModel = modelRow ? standKey(modelRow) : null;
  const [pieces, anchorPieces] = await Promise.all([
    toPieces(userId, pieceRows),
    toPieces(
      userId,
      anchorRows.filter((r): r is NonNullable<typeof r> => r !== undefined),
    ),
  ]);
  const anchors = new Map(anchorPieces.map((p) => [p.id, p]));
  const byLook = new Map<string, Look['pieces']>();
  pieceRows.forEach((row, i) => {
    const piece = pieces[i];
    if (!piece) return;
    const list = byLook.get(row.lookId) ?? [];
    list.push({ piece, slot: row.slot, role: LookRole.nullable().parse(row.role) });
    byLook.set(row.lookId, list);
  });
  const wears = new Map(stats.map((s) => [s.lookId, s]));
  const pinned = new Map<string, string[]>();
  for (const p of pinRows) {
    if (!p.lookId) continue;
    const days = pinned.get(p.lookId) ?? [];
    if (days.at(-1) !== p.dayDate) days.push(p.dayDate);
    pinned.set(p.lookId, days);
  }
  // Rows never leave as-is (CLAUDE.md rule 8): parse through the contract.
  const images = new Map(
    await Promise.all(
      renders.map(async (a) => [a.id, await toImage(mediaDelivery, userId, a)] as const),
    ),
  );
  return rows.map((row) => {
    const proposals = proposalsOf(row.proposals);
    const anchor = row.anchorPieceId ? anchors.get(row.anchorPieceId) : undefined;
    // Robes' picture is the frame, else the render on her model; a picture whose renditions failed
    // gives way to the next. The record is the one she picked, else her photograph when she has
    // one (it leads, legacy "You" first), else Robes' picture.
    const usable = (id: string | null) => {
      const img = id ? images.get(id) : undefined;
      return img && img.status !== 'failed' ? img : null;
    };
    // A look Robes framed that she has since dressed on her model (Dress your model, Annie 1 Dec):
    // her model's render is the newer claim on the picture, so it leads, and Robes' shot is kept
    // beside it (`shot`). A frame redrawn after it takes the lead back (its key is the claim).
    const frameKeyed = row.renderKey?.startsWith('frame:') ?? false;
    const onHer =
      row.frameAssetId !== null && !frameKeyed && row.renderKey !== null
        ? usable(row.renderAssetId)
        : null;
    // Hidden (D19), Robes' picture is kept on the row but leaves the stack until a redraw lands.
    const model = row.robesHidden
      ? null
      : (onHer ?? usable(row.frameAssetId) ?? usable(row.renderAssetId));
    // Her photographs, the one in front first (D13); a photograph whose renditions failed drops
    // out of the stack. `photo` is the first of them, else the single photograph of older rows.
    const stack = imageRows.flatMap((r) => {
      if (r.lookId !== row.id) return [];
      const image = usable(r.assetId);
      return image ? [{ id: r.id, image, position: r.position }] : [];
    });
    const photo = stack[0]?.image ?? usable(row.photoAssetId);
    const record: 'photo' | 'model' =
      row.robesHidden && photo
        ? 'photo'
        : row.recordImage === 'model' || row.recordImage === 'photo'
          ? row.recordImage
          : photo
            ? 'photo'
            : 'model';
    const image = (record === 'photo' ? (photo ?? model) : (model ?? photo)) ?? null;
    const frameRender = row.renderKey?.startsWith('frame:') ?? false;
    // A frame is still coming while a job draws it (a claim younger than 10 minutes) or while its
    // renditions are made: in AWS they run later, from the S3 event, after the row says ready.
    const drawing =
      frameRender &&
      row.renderStatus === 'pending' &&
      row.renderClaimedAt !== null &&
      now - row.renderClaimedAt.getTime() < CLAIM_MS;
    const framePending =
      drawing || (row.frameAssetId ? images.get(row.frameAssetId)?.status === 'pending' : false);
    const lookPieces = byLook.get(row.id) ?? [];
    const styling = Styling.catch({}).parse(row.styling ?? {});
    // The picture was drawn for another rack than this one (plan 2026-11-03 §1.4): the frame's
    // key, or the render's rack hash, no longer matches the pieces and how they are worn. Both
    // count the proposals (found in her photograph, or added by the prompt): they are drawn too.
    const pictureStale =
      row.frameAssetId && row.frameKey && !onHer
        ? row.frameKey !==
          frameKey(
            lookPieces.map((p) => p.piece.id),
            proposals.map((p) => ({ name: p.name, brand: p.brand, key: p.key })),
            styling,
            row.pictureNote,
          )
        : row.renderAssetId !== null &&
            row.renderStatus === 'ready' &&
            !frameRender &&
            row.renderKey
          ? row.renderKey.split(':').at(-1) !==
            rackHash(
              lookPieces.map((p) => ({ id: p.piece.id })),
              styling,
              row.pictureNote,
              proposals,
            )
          : false;
    return Look.parse({
      id: row.id,
      status: LookStatus.parse(row.status),
      name: row.name,
      nameProvisional: row.nameProvisional,
      note: row.note,
      source: row.source,
      originLookId: row.originLookId,
      climateBand: row.climateBand,
      seasons: row.seasons,
      tags: tags.get(row.id) ?? [],
      image,
      photo,
      model,
      record,
      images: stack,
      robesHidden: row.robesHidden,
      pictureNote: row.pictureNote,
      frame: row.frameAssetId !== null && !onHer,
      shot: onHer ? usable(row.frameAssetId) : null,
      framePending,
      // A piece found in her own photograph is hers to file, never Robes' composition.
      composedByRobes: ROBES_SOURCES.has(row.source) || proposals.some((p) => !p.capture),
      // A frame look never renders on her model (legacy 2026-10-07).
      onModel: frameRender ? null : (row.renderStatus ?? null),
      pictureStale,
      modelStale:
        currentModel !== null &&
        !frameRender &&
        row.renderAssetId !== null &&
        row.renderStatus === 'ready' &&
        row.renderKey !== null &&
        renderModelOf(row.renderKey) !== currentModel,
      // The tag follows Robes' picture while it is the one shown: the row's record of what it
      // stood on, else (a render from before the column) its key.
      onRobesModel:
        record === 'model' &&
        model !== null &&
        (row.stoodOn ?? (frameRender ? null : stoodOnOf(row.renderKey))) === 'robes',
      pieces: lookPieces,
      proposals,
      proposalImages: Object.fromEntries(
        proposals.flatMap((p) => {
          const still = p.stillAssetId ? usable(p.stillAssetId) : null;
          return still ? [[p.key, still] as const] : [];
        }),
      ),
      captureImages: Object.fromEntries(
        proposals.flatMap((p) => {
          const crop = p.capture ? usable(p.capture.cropAssetId) : null;
          return crop ? [[p.key, crop] as const] : [];
        }),
      ),
      styling,
      edits: Edits.catch({}).parse(row.edits ?? {}),
      anchor: anchor
        ? { id: anchor.id, label: anchor.label, brand: anchor.brand, image: anchor.image }
        : null,
      setId: row.setId,
      setIndex: row.setIndex,
      seedId: row.seedId,
      dateHint: row.dateHint,
      timesWorn: Number(wears.get(row.id)?.timesWorn ?? 0),
      lastWornOn: wears.get(row.id)?.lastWornOn ?? null,
      pinnedOn: pinned.get(row.id) ?? [],
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    });
  });
}

export async function toLook(userId: UserId, row: LookRow | undefined): Promise<Look> {
  if (!row) throw new ApiError('not_found');
  const [look] = await toLooks(userId, [row]);
  if (!look) throw new ApiError('not_found');
  return look;
}

// Someone else's piece is indistinguishable from a missing one.
export async function withOwnedPieces<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (err) {
    if (err instanceof LookPiecesNotFound) throw new ApiError('not_found');
    throw err;
  }
}

export async function suggestedName(userId: UserId, firstPieceId: string | undefined) {
  const first = firstPieceId ? await repos.wardrobe.get(userId, firstPieceId) : undefined;
  // Short enough to read whole on a Lookbook tile (Annie, 3 Dec).
  return robesLookName(copy.suggestedName(first?.label ?? null));
}
