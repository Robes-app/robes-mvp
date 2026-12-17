import type { TwinSpec } from '@robes/core/avatar';
import * as v20 from './v20';

// v21 (17 Dec 2026), on v20: her twin is always drawn in the base layer, never in the clothes she
// wears in her photograph.
// - Annie, 17 Dec: two twins drawn from her close-up came back dressed in what she wore in it, a
//   ribbed cardigan over a tee with a pendant necklace (and trousers to match), and a charcoal tank
//   with jeans. v14's "ignore its … clothes" was one clause at the prompt's end, after the base
//   layer, and Gemini copied the photograph's clothes and jewellery over the words. Every render
//   then dressed that twin: its BASE SHORTS (v19) are the reference portrait's, so a clothed twin
//   also leaks into the looks.
// - Now the face line says at once that IMAGE 1 gives her face and hair only and that she is
//   changed out of what she wears there; the base layer is its own CLOTHING section naming it as
//   the only thing she wears; and the framing asks for her bare feet, not "both shoes" (v1's
//   frame, which contradicted barefoot).
// Renders and frames are v20's.
export * from './v20';
export const VERSION = 21;

export type RenderPiece = v20.RenderPiece;

const V3_FACE = (her: string) =>
  `IMAGE 1 is a photograph of this exact person. Reproduce ${her} face exactly`;

export function faceOnlyLead(gender: TwinSpec['gender']): string {
  const man = gender === 'man';
  const her = man ? 'his' : 'her';
  const she = man ? 'he' : 'she';
  return `IMAGE 1 is a photograph of this exact person, used for ${her} face and hair ONLY. Whatever ${she} wears in it — top, cardigan, jumper, jacket, shirt, jeans, trousers, necklace, earrings or any other clothing or jewellery — is NOT drawn: ${she} has changed out of it into the base layer described under CLOTHING. Reproduce ${her} face exactly`;
}

export function clothingLine(gender: TwinSpec['gender'], hasFace = true): string {
  const man = gender === 'man';
  const whatever = hasFace ? `, whatever IMAGE 1 shows ${man ? 'him' : 'her'} wearing` : '';
  return man
    ? `CLOTHING: he wears ONLY a plain fitted crew-neck T-shirt and plain fitted knee-length shorts, both in one soft neutral tone close to his skin, like a seamless base layer — nothing over them, nothing else. Barefoot. No jumper, jacket, shirt, jeans or trousers, no watch, no jewellery, no logos, no patterns${whatever}.`
    : `CLOTHING: she wears ONLY a seamless base layer in one soft neutral tone close to her skin — a fitted scoop-neck stretch tank top and matching fitted mid-thigh shorts, like a seamless shapewear set — nothing over it, nothing else. Barefoot, her legs bare below the shorts. No cardigan, jumper, jacket, shirt, jeans, trousers or skirt, no necklace, no earrings, no jewellery, no logos, no patterns${whatever}.`;
}

// v3's base-layer sentences, which CLOTHING replaces.
const V3_BASE_HERS =
  'She wears a minimal seamless base layer in one soft neutral tone close to her skin — a fitted scoop-neck stretch tank top and matching fitted mid-thigh shorts, like a seamless shapewear set — barefoot, no accessories, no jewellery, no logos, no patterns.';
const V3_BASE_HIS =
  'He wears a minimal fitted base layer in one soft neutral tone close to his skin — a plain fitted crew-neck T-shirt and plain fitted knee-length shorts — barefoot, no accessories, no jewellery, no logos, no patterns.';
const SHOES_IN_FRAME = 'both shoes fully visible with clear space below';
const FEET_IN_FRAME = 'both bare feet fully visible with clear space below';

function swap(prompt: string, from: string, to: string): string {
  if (!prompt.includes(from))
    throw new Error(`the twin prompt no longer holds "${from.slice(0, 40)}…"`);
  return prompt.replace(from, to);
}

export function buildTwinPrompt(s: TwinSpec): string {
  const man = s.gender === 'man';
  let p = v20.buildTwinPrompt(s);
  p = swap(p, man ? V3_BASE_HIS : V3_BASE_HERS, clothingLine(s.gender, s.hasFace));
  p = swap(p, SHOES_IN_FRAME, FEET_IN_FRAME);
  if (s.hasFace) p = swap(p, V3_FACE(man ? 'his' : 'her'), faceOnlyLead(s.gender));
  return p;
}
