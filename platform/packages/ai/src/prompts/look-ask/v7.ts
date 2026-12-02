import * as v6 from './v6';

// v7 (the same tester, 1 Dec). Robes reads the look's list of pieces and never sees its picture,
// so it answered what she saw with the list: "Untuck my trousers" got "Trousers are not tucked,
// so there is nothing to untuck", and "Remove top underneath trench" got "There is no top on the
// look to remove" when the drawing had added one. v7 tells it that her words about the picture
// are the truth: a piece she says is worn wrong is "styled" on that piece, and something drawn
// that is on no row is a "picture" note saying it should not be there. Everything else is v6's.
export * from './v6';
export const VERSION = 7;

export function buildSystem(ctx: v6.AskContext): string {
  return `${v6.buildSystem(ctx)}

SHE SEES THE PICTURE, ROBES DOES NOT: Robes reads only the list above; she is looking at the drawing. What she says about it is true, even when the list says otherwise — never answer that something is not so ("they are not tucked", "there is no top"). How one listed piece is drawn or worn ("untuck my trousers", "the sleeves are rolled") is "styled" on that piece, the note saying how it should be ("untucked, falling over the boots"). Something drawn that is on no row ("remove the top under the trench", "take off the belt") is intent "picture", the note saying it should not be there ("no top under the trench coat").`;
}
