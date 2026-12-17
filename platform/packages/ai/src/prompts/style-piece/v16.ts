import { type Garment, withLengths } from '../garments';
import * as v15 from './v15';

// v16 (plan 2026-12-08-piece-length): her own length for a piece rides its garment line on the
// frame as a fact over the photograph, as on avatar v17's (garments.ts withLengths). Everything
// else is v15's.
export * from './v15';
export const VERSION = 16;

export type FramePiece = v15.FramePiece & Pick<Garment, 'length'>;

export function buildImagePrompt(
  opts: Omit<Parameters<typeof v15.buildImagePrompt>[0], 'pieces'> & {
    pieces: readonly FramePiece[];
  },
): string {
  return withLengths(v15.buildImagePrompt(opts), opts.pieces);
}
