import { type Garment, photoDecidesLength } from '../garments';
import * as v14 from './v14';

// v15 (Jenny, 7 Dec 2026): a photographed garment's length is its photograph's. A hanger shot's
// read named her turtleneck "Cropped" and her ankle-length skirt "midi", and the drawing followed
// the words over the photograph. Length words now leave a photographed piece's name, shape and
// detail on the frame's garment lines, as on avatar v16's (garments.ts photoDecidesLength).
// Everything else is v14's.
export * from './v14';
export const VERSION = 15;

export type FramePiece = v14.FramePiece & Pick<Garment, 'ownPhoto'>;

export function buildImagePrompt(
  opts: Omit<Parameters<typeof v14.buildImagePrompt>[0], 'pieces'> & {
    pieces: readonly FramePiece[];
  },
): string {
  return v14.buildImagePrompt({ ...opts, pieces: photoDecidesLength(opts.pieces) });
}
