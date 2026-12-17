import { type Garment, photoDecidesLength } from '../garments';
import * as v12 from './v12';
import * as v15 from './v15';

// v16 (Jenny, 7 Dec 2026), on v15, two changes to the render and the frame redraw:
//   1. A garment drawn from her own photo takes its length from it. Her turtleneck read
//      "Cropped", her velvet jacket named "cropped" and her ankle-length skirt named "midi" were
//      drawn just so, though each photo was sent: the read had guessed from hanger shots. Length
//      words now leave such a piece's name, shape and detail (garments.ts photoDecidesLength);
//      a seeded or Shop piece keeps its brand's name.
//   2. Trousers keep their length with or without shoes listed. v12's HEMS line rode only with
//      listed shoes, so her velvet trousers, worn with none, were drawn ending above the ankle.
//      Now it rides whenever trousers are worn, and says that full length, to the shoe, is the
//      rule unless the photograph plainly shows a cropped leg. Her own note on the hem still wins.
export * from './v15';
export const VERSION = 16;

export type RenderPiece = v15.RenderPiece & Pick<Garment, 'ownPhoto'>;

const TROUSERS = /\b(trousers?|jeans|pants|slacks|chinos|joggers|culottes|flares|palazzos?)\b/i;
const NOT_TROUSERS = /\b(skirts?|shorts|dress(es)?|skorts?)\b/i;
const OWN_HEM = /\b(tuck\w*|roll\w*|cuff\w*|turn\w* up|crop\w*|cut short)\b/i;

export const HEMS =
  'HEMS: the trousers fall to their own length, as their photograph shows it — full length, to the shoe, unless their photograph plainly shows a cropped leg. Never tucked into boots, never shortened or cropped to show the shoes or the ankle.';

function hems(prompt: string, pieces: readonly RenderPiece[]): string {
  const trousers = pieces.filter((p) => TROUSERS.test(p.name) && !NOT_TROUSERS.test(p.name));
  if (trousers.length === 0 || trousers.some((p) => OWN_HEM.test(p.styled ?? ''))) return prompt;
  if (prompt.includes(v12.HEMS)) return prompt.replace(v12.HEMS, HEMS);
  const lines = prompt.split('\n');
  const at = lines.findIndex((l) => l.startsWith('NOTHING UNLISTED'));
  if (at < 0) return prompt;
  lines.splice(at + 1, 0, HEMS);
  return lines.join('\n');
}

type Rest<F> = F extends (g: never, p: never, ...rest: infer R) => string ? R : never;

export function buildRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v15.buildRenderPrompt>
): string {
  const own = photoDecidesLength(pieces);
  return hems(v15.buildRenderPrompt(gender, own, ...rest), own);
}

export function buildFrameRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v15.buildFrameRenderPrompt>
): string {
  const own = photoDecidesLength(pieces);
  return hems(v15.buildFrameRenderPrompt(gender, own, ...rest), own);
}
