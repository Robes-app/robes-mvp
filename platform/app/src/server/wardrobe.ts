import 'server-only';
import { ApiError } from '@robes/api';
import { type BatchPiecesOutput, Piece, type PieceImage, shopPictureImage } from '@robes/contracts';
import { wardrobe as copy } from '@robes/copy';
import { shopPicture } from '@robes/core/shop';
import { detailOf } from '@robes/core/taxonomy';
import { lengthOf, type QuarterTurn } from '@robes/core/wardrobe';
import type { AssetKind, UserId } from '@robes/db';
import { catalogMasterKey, encodeTurnRequest, mediaKeys } from '@robes/media';
import { after } from 'next/server';
import { toImage } from './asset-urls';
import { repos } from './db';
import { env } from './env';
import { createAndEnqueueJob } from './jobs';
import { mediaDelivery, mediaStorage } from './media';

type PieceRow = NonNullable<Awaited<ReturnType<typeof repos.wardrobe.get>>>;
type AssetRow = Awaited<ReturnType<typeof repos.assets.getManyForUser>>[number];

// A piece's picture wherever it is shown: her own photograph of it leads; a piece saved from the
// Shop shows the catalogue's picture, as its wish did (toWishes).
export async function pieceImage(
  userId: UserId,
  asset: AssetRow | undefined,
  pictureUrl: string | null,
): Promise<PieceImage | null> {
  return asset ? toImage(mediaDelivery, userId, asset) : shopPictureImage(shopPicture(pictureUrl));
}

async function toPiece(
  userId: UserId,
  row: PieceRow,
  asset: AssetRow | undefined,
  wearCount: number,
  wearFor: string[],
): Promise<Piece> {
  const image = await pieceImage(userId, asset, row.pictureUrl);
  // Rows never leave as-is (CLAUDE.md rule 8): parse through the contract.
  return Piece.parse({
    id: row.id,
    label: row.label,
    category: row.category,
    categoryL2: row.categoryL2,
    categoryL3: row.categoryL3,
    color: row.color,
    colourShade: row.colourShade,
    colourExtra: row.colourExtra,
    print: row.print,
    material: row.material,
    colourCheck: (row.itemDna as { colour_check?: unknown } | null)?.colour_check === true,
    materialCheck: (row.itemDna as { material_check?: unknown } | null)?.material_check === true,
    brandCheck: (row.itemDna as { brand_check?: unknown } | null)?.brand_check === true,
    brand: row.brand,
    notes: row.notes,
    status: row.status,
    detail: detailOf(
      (row.itemDna as { structural_dna?: { defining_detail?: unknown } } | null)?.structural_dna
        ?.defining_detail,
    ),
    length: lengthOf((row.itemDna as { length_hers?: unknown } | null)?.length_hers),
    heroPosition: row.heroPosition,
    seasonBand: row.seasonBand,
    seasons: row.seasons,
    wearFor,
    price: row.price === null ? null : Number(row.price),
    currency: row.currency,
    size: row.size,
    image,
    wearCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

export async function toPieces(userId: UserId, rows: PieceRow[]): Promise<Piece[]> {
  const assetIds = rows.flatMap((r) => (r.imageAssetId ? [r.imageAssetId] : []));
  const [assetRows, wears, wearFor] = await Promise.all([
    repos.assets.getManyForUser(userId, assetIds),
    repos.wardrobe.wearCounts(
      userId,
      rows.map((r) => r.id),
    ),
    repos.wardrobe.wearTags(
      userId,
      rows.map((r) => r.id),
    ),
  ]);
  const assets = new Map(assetRows.map((a) => [a.id, a]));
  return Promise.all(
    rows.map((r) =>
      toPiece(
        userId,
        r,
        r.imageAssetId ? assets.get(r.imageAssetId) : undefined,
        wears.get(r.id) ?? 0,
        wearFor.get(r.id) ?? [],
      ),
    ),
  );
}

export async function loadPiece(userId: UserId, id: string): Promise<Piece> {
  const row = await repos.wardrobe.get(userId, id);
  if (!row) throw new ApiError('not_found');
  const [piece] = await toPieces(userId, [row]);
  if (!piece) throw new ApiError('not_found');
  return piece;
}

// Rotate (a tester, Dec 2026: a jumper photographed sideways stayed sideways). The API may not
// read or write media/ (ADR-021: uploads/ only), so it hands the turn to RenditionFn, as the
// photo-read hands it a cut request: it reads the photograph and its cutout pair through her
// signed delivery, puts them in uploads/ beside a new asset, and the request (`TurnRequest`) last,
// whose arrival turns and renders the lot. Once ready the piece takes it
// (`adoptTurned`); until then it keeps the photo she turned. Nothing is read again and nothing is
// spent. A piece with no photograph of her own (a Shop picture) has nothing to turn.
export async function rotatePiece(
  userId: UserId,
  id: string,
  degrees: QuarterTurn,
): Promise<{ assetId: string }> {
  const row = await repos.wardrobe.get(userId, id);
  if (!row?.imageAssetId) throw new ApiError('not_found');
  const asset = await repos.assets.getForUser(userId, row.imageAssetId);
  if (asset?.status !== 'ready') throw new ApiError('not_found');
  const [master, cutout, reference] = await Promise.all([
    delivered(
      asset.catalogBase ? catalogMasterKey(asset.catalogBase) : mediaKeys.master(userId, asset.id),
    ),
    asset.hasCutout ? delivered(mediaKeys.cutout(userId, asset.id)) : null,
    asset.hasCutout ? delivered(mediaKeys.cutoutReference(userId, asset.id)) : null,
  ]);
  if (!master) throw new ApiError('not_found');
  const turned = await repos.assets.createPending(userId, {
    kind: asset.kind as AssetKind,
    contentType: 'image/jpeg',
    bytes: master.byteLength,
  });
  const put = (key: string, body: Uint8Array, contentType: string) =>
    mediaStorage.putObject(key, body, { contentType });
  const withCutout = Boolean(cutout && reference);
  await Promise.all([
    put(mediaKeys.turnPhoto(userId, turned.id), master, 'image/jpeg'),
    ...(cutout && reference
      ? [
          put(mediaKeys.turnCutout(userId, turned.id), cutout, 'image/webp'),
          put(mediaKeys.turnCutoutReference(userId, turned.id), reference, 'image/jpeg'),
        ]
      : []),
  ]);
  // The request last: its arrival is what has RenditionFn turn the rest.
  const request = mediaKeys.turn(userId, turned.id);
  await put(
    request,
    encodeTurnRequest({ pieceId: id, from: asset.id, degrees, cutout: withCutout }),
    'application/json',
  );
  // Dev has no S3 event: render here, as a finished upload does (upload-deps.ts).
  if (env.APP_ENV === 'dev') {
    after(async () => (await import('./local-rendition')).renderLocally(request));
  }
  return { assetId: turned.id };
}

// One of her media files, read through her signed delivery (the API holds no rights on media/).
// Null when it cannot be had.
async function delivered(key: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(await mediaDelivery.url(key), { signal: AbortSignal.timeout(10_000) });
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// Photos → reading pieces + one analyse job each. Re-sending the same photos returns the
// pieces already made from them, so a retried batch never duplicates (natural idempotency).
// Whether her phone sent a lift beside this photo (uploads/…/lift). Storage that cannot say reads
// as none: the piece keeps its photograph as it is.
export function liftedWith(userId: UserId, assetId: string): Promise<boolean> {
  return mediaStorage
    .head(mediaKeys.lift(userId, assetId))
    .then((found) => found !== null)
    .catch(() => false);
}

export async function createBatch(
  userId: UserId,
  assetIds: string[],
  traceparent?: string,
): Promise<BatchPiecesOutput> {
  const unique = [...new Set(assetIds)];
  // A photo read is vision.analyse, the full Flash (packages/ai/src/models.ts), not Lite.
  if (await repos.capacity.isExhausted(['gemini-flash'])) throw new ApiError('capacity');

  const assets = await repos.assets.getManyForUser(userId, unique);
  const usable = new Map(
    assets.filter((a) => a.kind === 'wardrobe' && a.status !== 'failed').map((a) => [a.id, a]),
  );
  if (usable.size !== unique.length) throw new ApiError('not_found');

  const existing = await repos.wardrobe.byImageAssets(userId, unique);
  const done = new Set(existing.map((p) => p.imageAssetId));
  const created: PieceRow[] = [];
  const jobs: BatchPiecesOutput['jobs'] = [];
  for (const assetId of unique.filter((id) => !done.has(id))) {
    const piece = await repos.wardrobe.create(userId, {
      label: copy.newPiece,
      imageAssetId: assetId,
      status: 'reading',
      acquiredVia: 'photo',
    });
    try {
      const job = await createAndEnqueueJob(
        userId,
        {
          kind: 'wardrobe_analyse',
          // Her phone sent what it lifted out of the photo: the read then asks for the piece to
          // be cut out of it (as photo-reads does for several pieces).
          input: (await liftedWith(userId, assetId))
            ? { pieceId: piece.id, lifted: true }
            : { pieceId: piece.id },
          quota: { metric: 'analyse.photo', cost: 1 },
        },
        traceparent,
      );
      created.push(piece);
      jobs.push({ pieceId: piece.id, jobId: job.jobId });
    } catch (err) {
      // No job means no reader; don't leave a piece stuck in "reading".
      await repos.wardrobe.remove(userId, piece.id);
      throw err;
    }
  }
  return { pieces: await toPieces(userId, [...existing, ...created]), jobs };
}

// Try again on a piece Robes couldn't read (audit F3): back to reading, one analyse job that keeps
// the piece whatever it finds (`keep`). Already reading, or not a failed read: as it stands.
export async function rereadPiece(
  userId: UserId,
  id: string,
  traceparent?: string,
): Promise<Piece> {
  if (await repos.capacity.isExhausted(['gemini-flash'])) throw new ApiError('capacity');
  const row = await repos.wardrobe.rereadFailed(userId, id);
  if (!row) return loadPiece(userId, id);
  try {
    await createAndEnqueueJob(
      userId,
      {
        kind: 'wardrobe_analyse',
        input: { pieceId: row.id, keep: true },
        quota: { metric: 'analyse.photo', cost: 1 },
      },
      traceparent,
    );
  } catch (err) {
    // No job means no reader: it goes back to how it was, never stuck in "reading".
    await repos.wardrobe.unreread(userId, row.id);
    throw err;
  }
  return loadPiece(userId, id);
}
