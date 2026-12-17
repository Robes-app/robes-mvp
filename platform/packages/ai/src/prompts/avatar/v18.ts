import { bareUnderLayers, photoDecidesLength } from '../garments';
import * as v17 from './v17';

// v18 (9 Dec 2026), on v17: a coat or jacket with nothing listed under it is drawn done up.
// v15 told the render that where a jacket, coat or neckline opens with no listed top beneath, her
// bare skin shows, and the one-piece prompt that nothing shows under the piece. For a dress or a
// top that is a neckline, and it stands (Liberty, 2 Dec: a nude panel in a deep-V gown). For a
// trench or a biker jacket with no top, it asked for a bare chest under an open coat: Gemini refused
// eight drawings on 9 Dec ("Couldn't dress her", two testers), blended an invented shirt into the
// coat, or drew skin at the collar. Now, while no top, dress or swimsuit is listed, the open layers
// are drawn closed, whatever their photograph or a styled note shows, and the bare-skin sentence is
// left out. Once she adds a top, v17's prompt stands unchanged. Look-ask v10 answers "wear it open"
// on such a look by offering a top instead.
export * from './v17';
export const VERSION = 18;

export type RenderPiece = v17.RenderPiece;

export const BARE_SKIN =
  ' Where a jacket, coat or neckline opens and no listed top is beneath it, her bare skin shows.';

export function fastenedLine(names: readonly string[]): string {
  const the = names.map((n) => `the ${n.slice(0, 120)}`);
  const which =
    the.length > 1 ? `${the.slice(0, -1).join(', ')} and ${the.at(-1)} are` : `${the[0]} is`;
  return `FASTENED: no top is listed, so ${which} worn done up — buttoned, zipped or wrapped closed from the hem to the top of its fastening, collar and lapels lying flat — so nothing shows beneath: no top, shirt, camisole, panel or bare chest. This holds whatever its photograph shows and however its line above says it is worn.`;
}

function fastened(prompt: string, pieces: readonly RenderPiece[]): string {
  // The names the garment lines carry (v16 drops length words from her own photo's piece).
  const open = bareUnderLayers(photoDecidesLength(pieces));
  if (open.length === 0) return prompt;
  const lines = prompt.replace(BARE_SKIN, '').split('\n');
  let last = -1;
  lines.forEach((l, i) => {
    if (l.startsWith('- ')) last = i;
  });
  if (last < 0) return prompt;
  lines.splice(last + 1, 0, fastenedLine(open.map((p) => p.name)));
  return lines.join('\n');
}

type Rest<F> = F extends (g: never, p: never, ...rest: infer R) => string ? R : never;

export function buildRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v17.buildRenderPrompt>
): string {
  return fastened(v17.buildRenderPrompt(gender, pieces, ...rest), pieces);
}

export function buildFrameRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v17.buildFrameRenderPrompt>
): string {
  return fastened(v17.buildFrameRenderPrompt(gender, pieces, ...rest), pieces);
}
