import * as v8 from './v8';

// v9 (Annie, 9 Dec 2026, testing v8 on staging): "they're cropped" on her jeans kept Cropped on the
// piece and also left "cropped" as the look's styled note, which the piece card prints under the
// name and which broke its layout. A length she gives one of her own pieces now lives on the piece
// alone: it never rides the "styled" note, and where the length is all she said, that piece has
// no styled note. Everything else is v8's.
export * from './v8';
export const VERSION = 9;

export const LENGTH_NOT_A_NOTE =
  'A length you put in "lengths" is kept on her piece and drawn from there: never write it in that piece\'s "styled" note too. When the length is all she said about the piece, it has no "styled" note; a note on how it is worn ("untucked") still stands, without the length.';

export function buildSystem(ctx: v8.AskContext): string {
  const s = v8.buildSystem(ctx);
  return ctx.rack.some((r) => r.owned && r.lengths?.length) ? `${s}\n${LENGTH_NOT_A_NOTE}` : s;
}
