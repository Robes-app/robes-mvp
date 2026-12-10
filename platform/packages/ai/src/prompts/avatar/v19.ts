import { bareUnderLayers, photoDecidesLength } from '../garments';
import * as v18 from './v18';

// v19 (10 Dec 2026), on v18: a coat keeps its own belt, and done up means done up.
// - Liberty, 9 Dec ("trenches now coming up without belts, twice"): v11's NOTHING UNLISTED said
//   "no belt unless it is listed", and v18 told the coat to be drawn closed "whatever its photograph
//   shows", so Gemini redrew the coat's front from its name and dropped the trench's own belt. A belt
//   or tie that belongs to a listed piece is now drawn with it, and FASTENED changes only how the
//   coat closes: colour, cut, fabric and details, belt included, stay as its photograph shows them.
// - The render trials of 10 Dec drew v18's trench open over a bare chest once in two, and the velvet
//   blazer with a plunging V of skin both times: the FASTENED line stood apart, after the garment
//   lines. Now each open layer's own line says it is worn closed too. A first draft asked for the
//   opening "high at the throat" and "its own belt fastened": the trials drew funnel necks, blazers
//   with no lapels and a belt on every jacket, so the collar stays as made and a belt only if it
//   has one.
export * from './v18';
export const VERSION = 19;

export type RenderPiece = v18.RenderPiece;

export const NO_BELT = 'No belt, scarf, hat, jewellery, bag or extra layer unless it is listed.';
export const OWN_BELT =
  'No separate belt, scarf, hat, jewellery, bag or extra layer unless it is listed; a belt, tie or sash that belongs to a listed piece (a trench coat’s own belt, a wrap coat’s tie) is part of that piece and is drawn with it, fastened, as its photograph shows it; never one a piece does not have.';

export const CLOSED_ON_LINE = ' Worn closed (see FASTENED).';

export function fastenedLine(names: readonly string[]): string {
  const the = names.map((n) => `the ${n.slice(0, 120)}`);
  const which =
    the.length > 1 ? `${the.slice(0, -1).join(', ')} and ${the.at(-1)} are` : `${the[0]} is`;
  return `FASTENED: no top is listed, so ${which} worn closed the way it is made to close — its buttons done up, its zip pulled up, and its own belt or tie fastened only if it has one — the fronts closed over the chest so nothing shows beneath: no top, shirt, camisole, panel or bare chest. Never add a belt, tie or fastening it does not have. Only how it closes changes: its collar, lapels, colour, cut, fabric and details stay as its photograph shows them, however its line above says it is worn.`;
}

function closed(prompt: string, pieces: readonly RenderPiece[]): string {
  const withBelt = prompt.replace(NO_BELT, OWN_BELT);
  const open = bareUnderLayers(photoDecidesLength(pieces));
  if (open.length === 0) return withBelt;
  const lines = withBelt.split('\n');
  const at = lines.findIndex((l) => l.startsWith('FASTENED: '));
  if (at < 0) return withBelt;
  lines[at] = fastenedLine(open.map((p) => p.name));
  for (const p of open) {
    const i = lines.findIndex(
      (l) => l.startsWith('- ') && l.includes(`the ${p.name.slice(0, 120)}`),
    );
    if (i >= 0 && !lines[i]?.endsWith(CLOSED_ON_LINE)) lines[i] += CLOSED_ON_LINE;
  }
  return lines.join('\n');
}

type Rest<F> = F extends (g: never, p: never, ...rest: infer R) => string ? R : never;

export function buildRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v18.buildRenderPrompt>
): string {
  return closed(v18.buildRenderPrompt(gender, pieces, ...rest), pieces);
}

export function buildFrameRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v18.buildFrameRenderPrompt>
): string {
  return closed(v18.buildFrameRenderPrompt(gender, pieces, ...rest), pieces);
}
