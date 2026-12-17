import * as v10 from './v10';

// v11 (Abby, 12 Dec 2026): the drawing put one sandal on her foot and the other on the floor; she
// asked for both shoes on her feet, and v6's "the picture got a piece wrong" filed it as "styled"
// on the sandals. The note "both shoes worn on feet" then stood under the piece on her look, as if
// it were how she wears them. A slip in the drawing, where a piece is not worn the way anyone
// wears it, is now a "picture" note: the picture is drawn again, and nothing is written on her
// pieces. A fact about the piece itself (its length, colour, a heel) stays "styled", as v6 says.
// Everything else is v10's.
export * from './v10';
export const VERSION = 11;

export const DRAWING_SLIP = `A SLIP IN THE DRAWING: when she says a piece is drawn in a way no one wears it — a shoe off her foot or one of a pair missing, an earring or glove missing on one side, a bag or piece floating, a piece drawn twice, a hand or limb wrong — she is pointing at a mistake in this picture, not at how she wears the piece. Intent "picture", the note saying what the picture should show in a few plain words ("both shoes on her feet"); "styled" stays empty, and nothing is written on any piece. How she wears a piece (tucked, open, sleeves rolled) and what the piece really is (its length, colour, a heel) stay "styled" on it.`;

export function buildSystem(ctx: v10.AskContext): string {
  return `${v10.buildSystem(ctx)}\n${DRAWING_SLIP}`;
}
