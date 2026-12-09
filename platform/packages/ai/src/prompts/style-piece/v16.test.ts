import { describe, expect, it } from 'vitest';
import * as v15 from './v15';
import { buildImagePrompt, VERSION } from './v16';

const opts = (pieces: Parameters<typeof buildImagePrompt>[0]['pieces']) => ({
  wearer: 'woman' as const,
  mode: 'dress-me' as const,
  fallback: false,
  pieceLabel: null,
  hasModel: true,
  hasFace: true,
  figure: 'a slim frame.',
  hasPiecePhoto: false,
  styleIcons: [],
  brief: null,
  way: { title: 'Saturday', eyebrow: 'Weekend', scene: '' },
  setting: 'studio' as const,
  pieces,
});
const skirt = {
  name: 'Navy satin skirt',
  category: 'Bottoms',
  color: 'Navy',
  brand: '',
  hasImage: true,
};

describe('style-piece v16 — her length rides the frame’s garment line', () => {
  it('says her length as a fact', () => {
    expect(VERSION).toBe(16);
    const p = buildImagePrompt(opts([{ ...skirt, length: 'ankle-length, the hem at the ankle' }]));
    expect(p).toContain('Its length, as she set it: ankle-length, the hem at the ankle.');
  });

  it('is v15 when she has set none', () => {
    expect(buildImagePrompt(opts([skirt]))).toBe(v15.buildImagePrompt(opts([skirt])));
  });
});
