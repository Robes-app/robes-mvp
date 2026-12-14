import sharp from 'sharp';
import { mediaKeys, type RenditionFormat } from './keys';
import { catalogMasterKey, type RenditionManifest } from './manifest';
import { renderFromMaster } from './render';
import type { MediaStorage } from './storage';

// The turns rotate offers: clockwise, in degrees.
export type QuarterTurn = 90 | 180 | 270;

const CONTENT_TYPES: Record<RenditionFormat, string> = { avif: 'image/avif', webp: 'image/webp' };
const CACHE_CONTROL = 'private, max-age=31536000, immutable';

export interface RotateDeps {
  storage: Pick<MediaStorage, 'getObject' | 'putObject'>;
}

export interface RotatedAsset {
  bucketKey: string;
  width: number;
  height: number;
  blurhash: string;
  bytes: number;
  renditions: RenditionManifest;
  hasCutout: boolean;
}

// A sideways photograph turned upright (rotate on the piece page). Every file is written under a
// new asset id rather than over the old one: keys are immutable and cached for good, so a turn
// written in place would go on showing the old picture. The master, its renditions and the
// cutout beside it all turn together, so what the drawing step is shown turns with them. Null
// when the photograph's master is gone.
export async function rotateAsset(
  deps: RotateDeps,
  userId: string,
  from: { id: string; hasCutout: boolean; catalogBase: string | null },
  toAssetId: string,
  degrees: QuarterTurn,
): Promise<RotatedAsset | null> {
  const source = await deps.storage.getObject(
    from.catalogBase ? catalogMasterKey(from.catalogBase) : mediaKeys.master(userId, from.id),
  );
  if (!source) return null;
  const { data, info } = await sharp(source)
    .rotate(degrees)
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  const master = { data, width: info.width, height: info.height };
  const masterKey = mediaKeys.master(userId, toAssetId);
  const put = (key: string, body: Uint8Array, contentType: string) =>
    deps.storage.putObject(key, body, { contentType, cacheControl: CACHE_CONTROL });

  const [rendered, hasCutout] = await Promise.all([
    renderFromMaster(master),
    from.hasCutout ? rotateCutout(deps, userId, from.id, toAssetId, degrees) : false,
    put(masterKey, master.data, 'image/jpeg'),
  ]);
  await Promise.all(
    rendered.renditions.map((r) =>
      put(
        mediaKeys.rendition(userId, toAssetId, r.width, r.format),
        r.data,
        CONTENT_TYPES[r.format],
      ),
    ),
  );
  return {
    bucketKey: masterKey,
    width: master.width,
    height: master.height,
    blurhash: rendered.blurhash,
    bytes: master.data.byteLength,
    renditions: {
      v: 1,
      master: { width: master.width, height: master.height },
      widths: [...new Set(rendered.renditions.map((r) => r.width))],
    },
    hasCutout,
  };
}

// The cutout and its white-ground twin, turned as the photograph is. Either missing leaves the
// new photograph without a cutout: its rectangle shows, as for any piece never cut out.
async function rotateCutout(
  deps: RotateDeps,
  userId: string,
  fromId: string,
  toId: string,
  degrees: QuarterTurn,
): Promise<boolean> {
  const [cutout, reference] = await Promise.all([
    deps.storage.getObject(mediaKeys.cutout(userId, fromId)),
    deps.storage.getObject(mediaKeys.cutoutReference(userId, fromId)),
  ]);
  if (!cutout || !reference) return false;
  const [turnedCutout, turnedReference] = await Promise.all([
    sharp(cutout).rotate(degrees).webp({ quality: 86, alphaQuality: 90 }).toBuffer(),
    sharp(reference).rotate(degrees).jpeg({ quality: 88, mozjpeg: true }).toBuffer(),
  ]);
  await Promise.all([
    deps.storage.putObject(mediaKeys.cutout(userId, toId), turnedCutout, {
      contentType: 'image/webp',
      cacheControl: CACHE_CONTROL,
    }),
    deps.storage.putObject(mediaKeys.cutoutReference(userId, toId), turnedReference, {
      contentType: 'image/jpeg',
      cacheControl: CACHE_CONTROL,
    }),
  ]);
  return true;
}
