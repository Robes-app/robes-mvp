import * as v11 from './v11';

// v12 (a tester's look, 1 Dec): grey full-length wide-leg trousers with pointed ankle boots were
// drawn cropped above the boots, as if tucked in; she asked to untuck them, then to make them
// longer. The boots' line asks for their shaft and toe "unmistakably" and the trousers' line says
// nothing of their length, so the model shortened the trousers to show the boots. v12 adds one
// line after NOTHING UNLISTED whenever trousers are worn with shoes: they fall to their own length
// over the shoes, never tucked in or cut short, unless her styling note for them says otherwise.
// Everything else is v11's.
export * from './v11';
export const VERSION = 12;

export type RenderPiece = v11.RenderPiece;

const TROUSERS = /\b(trousers?|jeans|pants|slacks|chinos|joggers|culottes|flares|palazzos?)\b/i;
const NOT_TROUSERS = /\b(skirts?|shorts|dress(es)?|skorts?)\b/i;
// Her own styling note for the trousers wins: "tucked into the boots", "rolled at the hem".
const OWN_HEM = /\b(tuck\w*|roll\w*|cuff\w*|turn\w* up|crop\w*|cut short)\b/i;

const isTrousers = (p: RenderPiece) => TROUSERS.test(p.name) && !NOT_TROUSERS.test(p.name);

export const HEMS =
  'HEMS: the trousers fall to their own length, as their photograph shows it, over the shoes — never tucked into boots, never shortened or cropped to show the shoes.';

export function hemsLine(prompt: string, pieces: readonly RenderPiece[]): string {
  if (!v11.hasShoes(pieces)) return prompt;
  const trousers = pieces.filter(isTrousers);
  if (trousers.length === 0 || trousers.some((p) => OWN_HEM.test(p.styled ?? ''))) return prompt;
  const lines = prompt.split('\n');
  const at = lines.findIndex((l) => l.startsWith('NOTHING UNLISTED'));
  if (at < 0) return prompt;
  lines.splice(at + 1, 0, HEMS);
  return lines.join('\n');
}

export function buildFrameRenderPrompt(
  ...args: Parameters<typeof v11.buildFrameRenderPrompt>
): string {
  return hemsLine(v11.buildFrameRenderPrompt(...args), args[1]);
}

export function buildRenderPrompt(...args: Parameters<typeof v11.buildRenderPrompt>): string {
  return hemsLine(v11.buildRenderPrompt(...args), args[1]);
}
