import * as v14 from './v14';

// v15 (Dec 2026), on v14, two changes to the render and the frame redraw (the twin draw is v14's):
//   1. The base layer is never clothing. Her model is drawn in a plain skin-tone tank top and
//      shorts so garments read against it, and the render kept it: one piece was asked "worn over
//      the plain fitted base layer from IMAGE 1" (a nude panel in a deep-V gown, Liberty 2 Dec),
//      and a full outfit let it through as a "simple essential" (a brown camisole under a velvet
//      blazer once the shoes were changed, Annie 3 Dec). Now it shows only where no listed piece
//      covers her (the shorts under one top), and never under or through a listed piece: where a
//      jacket or neckline opens with no listed top beneath, her bare skin shows.
//   2. Her expression holds. "Identical face" never named it, so a redraw for new shoes turned
//      her calm portrait into a broad smile. Now each picture keeps her portrait's calm, relaxed
//      expression unless she asks for another in her note on the picture ("make her smile"):
//      then her note decides it (Annie, 3 Dec: a smile when she asks, never ad hoc).
export * from './v14';
export const VERSION = 15;

export type RenderPiece = v14.RenderPiece;

export const BASE_LAYER_NOT_CLOTHING =
  'The plain skin-tone base layer the model wears in her reference portrait (a fitted tank top and shorts) is how the model was photographed, never part of an outfit: no top, camisole, vest or panel under or between the listed pieces unless one is listed. Where a jacket, coat or neckline opens and no listed top is beneath it, her bare skin shows.';

export const SAME_EXPRESSION =
  'Her expression stays as in her reference portrait: calm and relaxed, lips together. Never a new smile, never a different mood.';
// With her note on the picture: an expression she asks for there is drawn; nothing else changes it.
export const NOTED_EXPRESSION =
  'Her expression stays as in her reference portrait (calm and relaxed, lips together) unless her note on this photograph asks for another, such as a smile: then draw the expression her note asks for. Never a smile or mood she has not asked for.';
const NOTE = 'HER NOTE ON THIS PHOTOGRAPH';

const V14_ONE_PIECE =
  'this piece, worn over the plain fitted base layer from IMAGE 1 — nothing substituted, nothing extra';
const ONE_PIECE =
  'this piece — nothing substituted, nothing extra; the plain base layer from IMAGE 1 stays only where this piece leaves her uncovered, and never shows under or through it';
const UNLISTED = 'NOTHING UNLISTED: her outfit is exactly the listed pieces.';
const FRAMING = 'FULL-LENGTH FRAMING, HEAD TO TOE:';

function fixed(prompt: string): string {
  const outfit = prompt.includes(UNLISTED)
    ? prompt.replace(UNLISTED, `${UNLISTED} ${BASE_LAYER_NOT_CLOTHING}`)
    : prompt.replace(V14_ONE_PIECE, ONE_PIECE);
  const expression = prompt.includes(NOTE) ? NOTED_EXPRESSION : SAME_EXPRESSION;
  return outfit.replace(FRAMING, `${expression} ${FRAMING}`);
}

export function buildRenderPrompt(...args: Parameters<typeof v14.buildRenderPrompt>): string {
  return fixed(v14.buildRenderPrompt(...args));
}

export function buildFrameRenderPrompt(
  ...args: Parameters<typeof v14.buildFrameRenderPrompt>
): string {
  return fixed(v14.buildFrameRenderPrompt(...args));
}
