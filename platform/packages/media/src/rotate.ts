import type { QuarterTurn } from '@robes/core/wardrobe';
import sharp from 'sharp';
import { mediaKeys } from './keys';
import { IMAGE_LIMITS, RejectedImage } from './render';
import type { MediaStorage } from './storage';

const CACHE_CONTROL = 'private, max-age=31536000, immutable';

// A photograph turned clockwise, as a near-lossless JPEG for the master to be rendered from.
export async function turnPhoto(bytes: Uint8Array, degrees: QuarterTurn): Promise<Buffer> {
  try {
    return await sharp(bytes, { limitInputPixels: IMAGE_LIMITS.maxPixels })
      .rotate(degrees)
      .jpeg({ quality: 95 })
      .toBuffer();
  } catch {
    throw new RejectedImage('decode_failed');
  }
}

// The cutout pair sent beside a turned photograph (its request says so), turned with it and
// stored where a cutout of the new asset lives. One that cannot be read or turned leaves the new
// photograph without a cutout: its rectangle shows, as for any piece never cut out.
export async function storeTurnedCutout(
  storage: Pick<MediaStorage, 'getObject' | 'putObject'>,
  userId: string,
  assetId: string,
  degrees: QuarterTurn,
): Promise<boolean> {
  try {
    const [cutout, reference] = await Promise.all([
      storage.getObject(mediaKeys.turnCutout(userId, assetId)),
      storage.getObject(mediaKeys.turnCutoutReference(userId, assetId)),
    ]);
    if (!cutout || !reference) return false;
    const [turnedCutout, turnedReference] = await Promise.all([
      sharp(cutout).rotate(degrees).webp({ quality: 86, alphaQuality: 90 }).toBuffer(),
      sharp(reference).rotate(degrees).jpeg({ quality: 88, mozjpeg: true }).toBuffer(),
    ]);
    await Promise.all([
      storage.putObject(mediaKeys.cutout(userId, assetId), turnedCutout, {
        contentType: 'image/webp',
        cacheControl: CACHE_CONTROL,
      }),
      storage.putObject(mediaKeys.cutoutReference(userId, assetId), turnedReference, {
        contentType: 'image/jpeg',
        cacheControl: CACHE_CONTROL,
      }),
    ]);
    return true;
  } catch {
    return false;
  }
}
