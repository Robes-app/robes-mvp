import * as v5 from './v5';

// v6 (tester, 1 Dec 2026). Her grey wide-leg trousers were drawn cropped; she asked for them
// full length and Robes answered "I cannot change the length of the trousers you own." Her words
// were about the drawing, not the garment, and no intent said so: "styled" listed only how a
// piece is worn (tuck, roll, cuff) and "picture" only notes that name no piece. v6 sends a
// correction of how one of her pieces is drawn — its length, fit, shape, colour or a detail — to
// "styled" on that piece, whose note the render takes over the photograph (avatar v10's
// wornLine). Everything else is v5's, byte for byte.
export * from './v5';
export const VERSION = 6;
// Thinking is billed inside the cap: two production asks stopped at 2,384 of v1's 2,400 and were
// cut off mid-JSON (28 Nov; 3 of ~38 since 22 Nov). Thinking stays LOW (gemini.ts) and the cap
// gets style-piece's room, as on 7 Nov; only what is used is billed. The words sent are
// unchanged, so the version is too.
export const MAX_OUTPUT_TOKENS = 6000;

export function buildSystem(ctx: v5.AskContext): string {
  return `${v5.buildSystem(ctx)}

THE PICTURE GOT A PIECE WRONG: when she says one of the look's pieces is not drawn as it really is — its length, fit, shape, colour or a detail ("the trousers are full length", "they're longer than that", "my boots have a heel", "the coat is darker") — she is correcting the drawing, never asking to alter the garment. Intent "styled" on that piece: the note says how the piece really is, in a few plain words ("full length, to the shoe"). The piece stays, a KEEP piece too; nothing is swapped. Never answer that a piece she owns cannot be changed.`;
}
