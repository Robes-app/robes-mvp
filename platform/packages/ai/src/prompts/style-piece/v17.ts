import { type Garment, withWorn } from '../garments';
import * as v16 from './v16';

// v17 (Liberty, 15 Dec 2026): how a piece is worn ("untucked", "thrown over the shoulders") rides
// the frame's garment line last, in avatar v10's words, so it overrides how its photograph shows
// it worn. A suggestion's frame keyed its styling but never said it. A line with no styling note is
// v16's to the letter.
export * from './v16';
export const VERSION = 17;

export type FramePiece = v16.FramePiece & Pick<Garment, 'styled'>;

export function buildImagePrompt(
  opts: Omit<Parameters<typeof v16.buildImagePrompt>[0], 'pieces'> & {
    pieces: readonly FramePiece[];
  },
): string {
  return withWorn(v16.buildImagePrompt(opts), opts.pieces);
}
