import { describe, expect, it } from 'vitest';
import * as v16 from './v16';
import { buildFrameRenderPrompt, buildRenderPrompt, VERSION } from './v17';

const twin = { face: true, figure: 'a slim frame.' };
// Jenny's skirt, 7 Dec 2026: ankle-length, drawn mid-calf from a hanger photo.
const skirt = {
  name: 'Navy satin midi skirt',
  category: 'Bottoms',
  hasImage: true,
  ownPhoto: true,
  shape: ['Midi length', 'Bias-cut'],
  length: 'ankle-length, the hem at the ankle',
};
const trousers = { name: 'Black velvet trousers', category: 'Bottoms', hasImage: true };
const boots = { name: 'Brown ankle boots', category: 'Shoes', hasImage: false };

describe('avatar v17 — her length for a piece is a fact over its photograph', () => {
  it('is version 17', () => {
    expect(VERSION).toBe(17);
  });

  it('puts her length on the piece’s own garment line, on the render and the frame redraw', () => {
    for (const p of [
      buildRenderPrompt('woman', [skirt, boots], twin),
      buildFrameRenderPrompt('woman', [skirt, boots], null, twin),
    ]) {
      const line = p.split('\n').find((l) => l.includes('the Navy satin skirt'));
      expect(line).toContain(
        'Its length, as she set it: ankle-length, the hem at the ankle. That is true, whatever its photograph seems to show.',
      );
      expect(p.match(/Its length, as she set it/g)).toHaveLength(1);
    }
  });

  it('says it of a piece drawn from words alone too', () => {
    const p = buildRenderPrompt('woman', [{ ...skirt, hasImage: false }], twin);
    expect(p).toContain('- the Navy satin midi skirt');
    expect(p).toContain('Its length, as she set it: ankle-length');
  });

  it('drops the full-length HEMS line for trousers she set Cropped, and keeps it otherwise', () => {
    const cropped = { ...trousers, length: 'cropped, the hem above the ankle' };
    expect(buildRenderPrompt('woman', [cropped, boots], twin)).not.toContain(v16.HEMS);
    const full = { ...trousers, length: 'full length, the hem falling to the shoe' };
    expect(buildRenderPrompt('woman', [full, boots], twin)).toContain(v16.HEMS);
  });

  it('changes nothing when no piece has her length', () => {
    expect(buildRenderPrompt('woman', [trousers, boots], twin)).toBe(
      v16.buildRenderPrompt('woman', [trousers, boots], twin),
    );
  });
});
