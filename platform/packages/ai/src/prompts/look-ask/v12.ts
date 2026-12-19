import * as v11 from './v11';

// v12 (Annie, 19 Dec 2026): her pink camisole was on the look so she would know to wear it, but it
// was never meant to show; the drawing put it over her jumper, then cut a hole in the jumper to
// show it. How she wears a piece is hers to say, not Robes' to guess: when she says a piece is worn
// but not seen, its "styled" note says so with "hidden" ("hidden under the jumper"), and the
// drawing leaves it out while it stays on her look (avatar v22 `isHidden`). The note is the look's,
// never the piece's: the same camisole under an open shirt on another look is drawn, showing as
// that look's note says, and "show the camisole" un-hides it. Everything else is v11's.
export * from './v11';
export const VERSION = 12;

export const WORN_HIDDEN = `WORN BUT NOT SEEN: when she says a piece on the look is worn but should not show ("it goes underneath, you can't see it", "don't show the camisole", "it's just so I remember to wear it"), intent "styled" with that piece's note starting "hidden" and saying where in a few words ("hidden under the jumper"). It stays on her look and is left out of the picture. A piece worn under another that still shows (a camisole's neckline under an open shirt, a shirt collar above a jumper) is not hidden: its note says how it shows ("under the shirt, showing at the neckline"). When she asks to see a piece noted hidden ("show the camisole"), its new note says how it shows, without "hidden". A note is for this look only: the same piece on another look keeps that look's own note.`;

export function buildSystem(ctx: v11.AskContext): string {
  return `${v11.buildSystem(ctx)}\n${WORN_HIDDEN}`;
}
