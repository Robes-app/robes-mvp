import * as v21 from './v21';

// v22 (19 Dec 2026), on v21: a piece is drawn as it is really worn, not moved or cut to be seen.
// Annie, 19 Dec: "draw it unmistakably" and "each layer clearly visible" won over where things are.
// Her trousers' side zip was drawn down the centre front; her Max Mara coat came out with short
// sleeves so her jumper's contrast cuffs could show; a camisole meant to sit unseen under a crew-neck
// jumper was put on top of it, or seen through a hole cut in the jumper. A detail is still drawn
// unmistakably, where it sits; a layer shows only where it truly would.
//
// A piece she wears unseen ("hidden under the jumper", look-ask v12) stays on her look but is not
// drawn at all (`isHidden`): the render handler leaves it out of the prompt, its photographs and the
// rack the picture records.
export * from './v21';
export const VERSION = 22;

export type RenderPiece = v21.RenderPiece;

const DETAIL_WAS =
  'That is the point of this piece: draw it unmistakably, never softened into a plain version.';
const DETAIL_NOW =
  'That is the point of this piece: draw it unmistakably, never softened into a plain version, and exactly where it sits on the garment: a detail at the side or back stays at the side or back, however little of it shows from the front, and is never moved to be seen.';
const LAYERS_WAS =
  'each layer clearly visible where it shows, never left out, and no garment reshaped to make them fit';
const LAYERS_NOW =
  'each layer showing only where it really would when worn this way: no garment cut, shortened, opened or made sleeveless to show what is beneath it — a coat’s or jacket’s sleeves are full length and cover the sleeves beneath, unless its photograph shows otherwise — and no garment reshaped to make them fit';

function placed(prompt: string): string {
  return prompt.replaceAll(DETAIL_WAS, DETAIL_NOW).replace(LAYERS_WAS, LAYERS_NOW);
}

type Rest<F> = F extends (g: never, p: never, ...rest: infer R) => string ? R : never;

export function buildRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v21.buildRenderPrompt>
): string {
  return placed(v21.buildRenderPrompt(gender, pieces, ...rest));
}

export function buildFrameRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v21.buildFrameRenderPrompt>
): string {
  return placed(v21.buildFrameRenderPrompt(gender, pieces, ...rest));
}

// A styling note that says the piece is worn but not seen ("hidden under the jumper", "underneath,
// not visible"). A note that only says it is under something ("under the jumper") is not: a shirt
// under a jumper shows its collar.
const HIDDEN =
  /\b(hidden|unseen|invisible|not (?:be )?(?:visible|seen|shown|showing)|out of sight|(?:does|do)n[’']?t show)\b/i;

export function isHidden(note: string | null | undefined): boolean {
  return HIDDEN.test(note ?? '');
}
