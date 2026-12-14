import 'server-only';
import { randomUUID } from 'node:crypto';
import { ApiError } from '@robes/api';
import { type BatchPiecesOutput, Piece, type PieceImage, shopPictureImage } from '@robes/contracts';
import { wardrobe as copy } from '@robes/copy';
import { shopPicture } from '@robes/core/shop';
import { detailOf } from '@robes/core/taxonomy';
import { lengthOf } from '@robes/core/wardrobe';
import type { AssetKind, UserId } from '@robes/db';
import { mediaKeys } from '@robes/media';
import { type QuarterTurn, rotateAsset } from '@robes/media/process';
import { toImage } from './asset-urls';
import { repos } from './db';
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

// Rotate (a tester, Dec 2026: a jumper photographed sideways stayed sideways): her photograph,
// its renditions and its cutout turned on the server into a new asset, which becomes the piece's
// picture. Nothing is read again and nothing is spent. A piece with no photograph of her own (a
// Shop picture) has nothing to turn.
export async function rotatePiece(
  userId: UserId,
  id: string,
  degrees: QuarterTurn,
): Promise<Piece> {
  const row = await repos.wardrobe.get(userId, id);
  if (!row?.imageAssetId) throw new ApiError('not_found');
  const asset = await repos.assets.getForUser(userId, row.imageAssetId);
  if (asset?.status !== 'ready') throw new ApiError('not_found');
  const turnedId = randomUUID();
  const turned = await rotateAsset({ storage: mediaStorage }, userId, asset, turnedId, degrees);
  if (!turned) throw new ApiError('not_found');
  await repos.assets.createRotated(userId, {
    id: turnedId,
    kind: asset.kind as AssetKind,
    ...turned,
  });
  if (!(await repos.wardrobe.setPhoto(userId, id, turnedId))) throw new ApiError('not_found');
  return loadPiece(userId, id);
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
