import { type Garment, withLengths } from '../garments';
import * as v16 from './v16';

// v17 (plan 2026-12-08-piece-length), on v16: her own length for a piece rides its garment line as
// a fact over the photograph (garments.ts withLengths). Jenny's ankle-length skirt was drawn
// mid-calf from a hanger photo; once she sets Ankle, every look draws it to the ankle. Trousers she
// set Cropped drop v16's HEMS line, which would otherwise ask for full length to the shoe.
export * from './v16';
export const VERSION = 17;

export type RenderPiece = v16.RenderPiece & Pick<Garment, 'length'>;

const CROPPED = /^cropped\b/i;

function lengths(prompt: string, pieces: readonly RenderPiece[]): string {
  const out = withLengths(prompt, pieces);
  const trousersCropped = pieces.some(
    (p) => CROPPED.test(p.length ?? '') && /\b(trousers?|jeans|pants)\b/i.test(p.name),
  );
  return trousersCropped ? out.replace(`\n${v16.HEMS}`, '') : out;
}

type Rest<F> = F extends (g: never, p: never, ...rest: infer R) => string ? R : never;

export function buildRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v16.buildRenderPrompt>
): string {
  return lengths(v16.buildRenderPrompt(gender, pieces, ...rest), pieces);
}

export function buildFrameRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v16.buildFrameRenderPrompt>
): string {
  return lengths(v16.buildFrameRenderPrompt(gender, pieces, ...rest), pieces);
}
