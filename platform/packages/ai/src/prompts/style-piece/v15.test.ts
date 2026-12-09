import { describe, expect, it } from 'vitest';
import * as v14 from './v14';
import { buildImagePrompt, VERSION } from './v15';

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
// Jenny's skirt, 7 Dec 2026: ankle-length, read "midi" from a hanger photo.
const skirt = {
  name: 'Navy satin midi skirt',
  category: 'Bottoms',
  color: 'Navy',
  brand: '',
  hasImage: true,
  ownPhoto: true,
  shape: ['Midi length', 'Bias-cut'],
};

describe('style-piece v15 — a photographed piece’s length is its photograph’s', () => {
  it('takes length words out of a photographed piece on the frame', () => {
    expect(VERSION).toBe(15);
    const p = buildImagePrompt(opts([skirt]));
    expect(p).toContain('the Navy satin skirt (Navy Bottoms)');
    expect(p).toContain('Its shape: Bias-cut.');
    expect(p).not.toMatch(/midi/i);
  });

  it('leaves a piece drawn from words alone as v14 wrote it', () => {
    const words = opts([{ ...skirt, hasImage: false }]);
    expect(buildImagePrompt(words)).toBe(v14.buildImagePrompt(words));
  });
});
