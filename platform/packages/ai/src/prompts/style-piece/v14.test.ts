import { describe, expect, it } from 'vitest';
import * as v13 from './v13';
import { buildImagePrompt, VERSION } from './v14';

// Her look, Dec 2026: a photographed "Black elasticated lounge pant" drawn as cuffed sweatpants.
const opts = (pieces: Parameters<typeof buildImagePrompt>[0]['pieces']) => ({
  wearer: 'woman' as const,
  mode: 'dress-me' as const,
  fallback: false,
  pieceLabel: null,
  hasModel: true,
  hasFace: true,
  figure: 'an average height for a woman (165 cm), with balanced proportions, a slim frame.',
  hasPiecePhoto: false,
  styleIcons: [],
  brief: null,
  way: { title: 'Saturday', eyebrow: 'Weekend', scene: '' },
  setting: 'studio' as const,
  pieces,
});
const pant = {
  name: 'Black elasticated lounge pant',
  category: 'Bottoms',
  color: 'Black',
  brand: 'CAMILLA AND MARC',
  hasImage: true,
};
const proposal = { name: 'White leather trainers', category: 'Shoes', color: 'white', brand: '' };

describe('style-piece v14 — the photograph leads, the name identifies', () => {
  it('lets a photographed piece’s photograph decide its cut, length, hem, fabric and colour', () => {
    expect(VERSION).toBe(14);
    const p = buildImagePrompt(opts([pant]));
    expect(p).toContain(
      '- IMAGE 3: the Black elasticated lounge pant (Black Bottoms by CAMILLA AND MARC) — take ONLY this garment from that photograph, whoever wears it and whatever else it shows. The photograph decides its cut, length, hem, fabric and colour; its name only says which garment it is. Never draw a generic version of it.',
    );
    expect(p).not.toContain('true colour, cut, silhouette');
  });

  it('leaves a piece drawn from words alone, and everything else, as v13 wrote it', () => {
    const o = opts([pant, { ...proposal, hasImage: false }]);
    const p = buildImagePrompt(o);
    const before = v13.buildImagePrompt(o);
    expect(p).toContain('- the White leather trainers (white Shoes).');
    expect(p.split('\n').filter((l) => !l.includes('IMAGE 3:'))).toEqual(
      before.split('\n').filter((l) => !l.includes('IMAGE 3:')),
    );
    const words = opts([{ ...proposal, hasImage: false }]);
    expect(buildImagePrompt(words)).toBe(v13.buildImagePrompt(words));
  });
});
