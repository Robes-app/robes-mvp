import { shopPicture } from '@robes/core/shop';
import { catalogMasterKey, mediaKeys } from '@robes/media';
import type { MediaStorage } from '@robes/media/storage';

// The picture of a piece the drawing step is shown (cutout brief, 21 Nov 2026): the piece cut
// out of her photograph, on white, wherever one was stored; else the rectangle, as before. The
// rectangle carries whatever else was in the frame (her, the bed, the piece beside it) to the
// image model; the cutout carries the piece alone. Both are JPEGs. Every job that hands a
// piece's photograph to the image model reads it here.
export async function pieceReference(
  storage: Pick<MediaStorage, 'getObject'>,
  userId: string,
  assetId: string,
): Promise<Uint8Array | null> {
  const cutout = await storage
    .getObject(mediaKeys.cutoutReference(userId, assetId))
    .catch(() => null);
  return cutout ?? storage.getObject(mediaKeys.master(userId, assetId));
}

export type ReferenceMime = 'image/jpeg' | 'image/png' | 'image/webp';
export interface Reference {
  mimeType: ReferenceMime;
  data: Uint8Array;
}

// Where a proposal's picture is, as the render knows it: a ready asset of hers (a crop found in
// her photograph, or a seeded piece's still, whose file sits once in the shared catalog), or the
// Shop catalogue's picture on its CDN (shopPicture has held it to that one origin).
export interface ProposalPhoto {
  assetId: string | null;
  catalogBase: string | null;
  picture: string | null;
}

const SHOP_PICTURE_MAX_BYTES = 8 * 1024 * 1024;
const SHOP_PICTURE_TIMEOUT_MS = 10_000;
const MIMES: readonly ReferenceMime[] = ['image/jpeg', 'image/png', 'image/webp'];

// The picture of a piece Robes proposed, for the drawing step. Without one, or when it cannot be
// read, null: the piece is drawn from its words, never failing the render. Seed stills and Shop
// pictures were drawn from their names alone until 2 Dec 2026 (a sleeveless dress for a
// long-sleeved one, brown pumps for black).
export async function proposalReference(
  storage: Pick<MediaStorage, 'getObject'>,
  userId: string,
  photo: ProposalPhoto,
  fetcher: typeof fetch = fetch,
): Promise<Reference | null> {
  try {
    if (photo.assetId && photo.catalogBase) {
      const data = await storage.getObject(catalogMasterKey(photo.catalogBase));
      return data ? { mimeType: 'image/jpeg', data } : null;
    }
    if (photo.assetId) {
      const data = await pieceReference(storage, userId, photo.assetId);
      return data ? { mimeType: 'image/jpeg', data } : null;
    }
    const url = shopPicture(photo.picture);
    if (!url) return null;
    const res = await fetcher(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(SHOP_PICTURE_TIMEOUT_MS),
    });
    const mimeType = res.headers.get('content-type')?.split(';')[0]?.trim() as ReferenceMime;
    const length = Number(res.headers.get('content-length') ?? 0);
    if (!res.ok || !MIMES.includes(mimeType) || length > SHOP_PICTURE_MAX_BYTES) return null;
    const data = new Uint8Array(await res.arrayBuffer());
    if (data.byteLength === 0 || data.byteLength > SHOP_PICTURE_MAX_BYTES) return null;
    return { mimeType, data };
  } catch {
    return null;
  }
}

// The picture of her own piece the drawing step is shown. A piece saved from the Shop is drawn
// from the catalogue's picture of it, the most accurate picture of the piece (Annie, 3 Dec 2026);
// failing that (none, or it cannot be read), her photograph, cut out where it can be. Null when
// there is neither: the piece is drawn from its words.
export async function ownedReference(
  storage: Pick<MediaStorage, 'getObject'>,
  userId: string,
  piece: { imageAssetId: string | null; picture?: string | null },
  fetcher: typeof fetch = fetch,
): Promise<Reference | null> {
  if (piece.picture) {
    const shop = await proposalReference(
      storage,
      userId,
      { assetId: null, catalogBase: null, picture: piece.picture },
      fetcher,
    );
    if (shop) return shop;
  }
  if (!piece.imageAssetId) return null;
  const data = await pieceReference(storage, userId, piece.imageAssetId).catch(() => null);
  return data ? { mimeType: 'image/jpeg', data } : null;
}
