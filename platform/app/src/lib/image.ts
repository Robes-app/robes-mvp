import type { AssetRendition, PieceImage } from '@robes/contracts';

// WebP renditions as src + srcSet; null until the asset has rendered.
export function imageSources(
  renditions: readonly AssetRendition[],
): { src: string; srcSet: string } | null {
  if (renditions.length === 0) return null;
  const sorted = [...renditions].sort((a, b) => a.width - b.width);
  const largest = sorted.at(-1);
  if (!largest) return null;
  return {
    src: largest.webp,
    srcSet: sorted.map((r) => `${r.webp} ${r.width}w`).join(', '),
  };
}

// A piece's picture for a thumbnail drawn by hand (PieceImage in components/wardrobe does this
// itself), ready to spread onto `Image` after its other props: the piece cut out of her
// photograph, whole on white, where one was made (cutout brief); else the photograph, as before.
// The blurhash is the photograph's, so a cutout loads without one. Native twin: pieceSource in
// mobile/src/lib/images.ts.
export function pieceSources(image: Pick<PieceImage, 'renditions' | 'cutout'> | null | undefined):
  | { src: string; srcSet: string }
  | {
      src: string;
      className: string;
      frameClassName: string;
      blurhash: null;
      'data-cutout': true;
    }
  | null {
  if (!image) return null;
  if (image.cutout) {
    return {
      src: image.cutout,
      className: 'object-contain!',
      frameClassName: 'bg-surface-raised!',
      blurhash: null,
      'data-cutout': true,
    };
  }
  return imageSources(image.renditions);
}

// Loads and decodes a piece's picture as PieceImage will show it, so a swap to it shows at once
// (rotate's turned photograph standing in for the spun one). Never fails: a picture that will not
// load here loads as it would have.
export async function preloadPieceImage(
  image: Pick<PieceImage, 'renditions' | 'cutout'> | null | undefined,
  sizes: string,
): Promise<void> {
  if (!image || typeof window === 'undefined') return;
  const img = new window.Image();
  const sources = image.cutout ? null : imageSources(image.renditions);
  if (image.cutout) img.src = image.cutout;
  else if (sources) {
    img.sizes = sizes;
    img.srcset = sources.srcSet;
    img.src = sources.src;
  } else return;
  await img.decode().catch(() => {});
}
