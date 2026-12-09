import { describe, expect, it } from 'vitest';
import * as v12 from './v12';
import * as v15 from './v15';
import { buildFrameRenderPrompt, buildRenderPrompt, HEMS, VERSION } from './v16';

const twin = { face: true, figure: 'a slim frame.' };

// Jenny's pieces, 7 Dec 2026, as production read them from hanger photos (app.generation_calls).
const turtleneck = {
  name: 'Black ribbed turtleneck top',
  category: 'Tops',
  color: 'Jet',
  hasImage: true,
  ownPhoto: true,
  shape: ['Fitted', 'Cropped', 'Long-sleeve'],
  detail: 'Cropped ribbed knit turtleneck',
};
const jacket = {
  name: 'Black cropped velvet jacket',
  category: 'Outerwear',
  color: 'Jet',
  hasImage: true,
  ownPhoto: true,
  shape: ['Cropped', 'Tailored', 'Open front'],
  detail: 'Contrast trimmed open front lapels',
};
const trousers = {
  name: 'Black velvet trousers',
  category: 'Bottoms',
  color: 'Jet',
  hasImage: true,
  ownPhoto: true,
  shape: ['Wide-leg', 'High-waisted', 'Straight-cut'],
  detail: 'Plush crushed velvet texture',
};
const skirt = {
  name: 'Navy satin midi skirt',
  category: 'Bottoms',
  color: 'Jet',
  hasImage: true,
  ownPhoto: true,
  shape: ['Midi length', 'Bias-cut', 'Fluid drape'],
  detail: 'Delicate picot trim elasticated waistband',
};
const boots = {
  name: 'Brown leather heeled ankle boots',
  category: 'Shoes',
  color: 'Chocolate',
  hasImage: true,
  ownPhoto: true,
  shape: ['Mid-calf', 'Block heel', 'Square toe'],
};
const mini = {
  name: 'Black velvet mini skirt',
  category: 'Bottoms',
  hasImage: true,
  ownPhoto: true,
  shape: ['Mini', 'A-line'],
};

describe('avatar v16 — a photographed piece’s length is its photograph’s; trousers keep theirs', () => {
  it('is version 16', () => {
    expect(VERSION).toBe(16);
  });

  it('takes the read’s length words out of a photographed piece’s name, shape and detail', () => {
    const p = buildRenderPrompt('woman', [turtleneck, skirt], twin);
    expect(p).toContain('the Black ribbed turtleneck top');
    expect(p).toContain('Its shape: Fitted, Long-sleeve.');
    expect(p).toContain('Its defining detail: Ribbed knit turtleneck.');
    expect(p).toContain('the Navy satin skirt (Jet Bottoms)');
    expect(p).toContain('Its shape: Bias-cut, Fluid drape.');
    expect(p).not.toMatch(/cropped|midi/i);
  });

  it('renames a photographed jacket on its garment line and in the layers line alike', () => {
    const tank = { name: 'Black scoop neck tank top', category: 'Tops', hasImage: true };
    const p = buildRenderPrompt('woman', [jacket, tank, trousers], twin);
    expect(p).toContain('the Black velvet jacket (Jet Outerwear)');
    expect(p).toContain('then the Black velvet jacket as the outer layer');
    expect(p).toContain('Its shape: Tailored, Open front.');
    expect(p.replace(HEMS, '')).not.toMatch(/cropped/i);
  });

  // A seeded or Shop piece's name is the brand's; a piece found in her outfit photo was read on her.
  it('keeps the words of a piece whose photo is not her own photo of her piece', () => {
    const seeded = { name: 'Plisse Metallic Maxi Dress', category: 'Dresses', hasImage: true };
    expect(buildRenderPrompt('woman', [seeded], twin)).toContain('the Plisse Metallic Maxi Dress');
    expect(buildRenderPrompt('woman', [{ ...skirt, ownPhoto: false }], twin)).toContain(
      'Its shape: Midi length, Bias-cut, Fluid drape.',
    );
  });

  it('keeps the words of a piece drawn from its name alone, of shoes, and "mini"', () => {
    const p = buildRenderPrompt('woman', [{ ...skirt, hasImage: false }, boots, mini], twin);
    expect(p).toContain('the Navy satin midi skirt');
    expect(p).toContain('Its shape: Mid-calf, Block heel, Square toe.');
    expect(p).toContain('the Black velvet mini skirt');
  });

  // Her velvet suit: trousers and no shoes listed, drawn ending above the ankle.
  it('gives trousers their length with no shoes listed', () => {
    const p = buildRenderPrompt('woman', [jacket, trousers], twin);
    expect(v15.buildRenderPrompt('woman', [jacket, trousers], twin)).not.toContain('HEMS');
    expect(p.match(/HEMS/g)).toHaveLength(1);
    expect(p).toContain(HEMS);
    const lines = p.split('\n');
    expect(lines.findIndex((l) => l === HEMS)).toBe(
      lines.findIndex((l) => l.startsWith('NOTHING UNLISTED')) + 1,
    );
  });

  it('replaces v12’s line when shoes are listed, once, on the render and the frame redraw', () => {
    for (const p of [
      buildRenderPrompt('woman', [trousers, boots], twin),
      buildFrameRenderPrompt('woman', [trousers, boots], null, twin),
    ]) {
      expect(p).toContain(HEMS);
      expect(p).not.toContain(v12.HEMS);
      expect(p.match(/HEMS/g)).toHaveLength(1);
    }
  });

  it('leaves the hem to her note on the trousers, and adds nothing without trousers', () => {
    const tucked = { ...trousers, styled: 'tucked into the boots' };
    expect(buildRenderPrompt('woman', [tucked, boots], twin)).not.toContain('HEMS');
    expect(buildRenderPrompt('woman', [skirt, boots], twin)).not.toContain('HEMS');
  });

  it('changes nothing for an outfit without length words or trousers', () => {
    const top = {
      name: 'White button-up shirt',
      category: 'Tops',
      hasImage: true,
      shape: ['Relaxed fit'],
    };
    expect(buildRenderPrompt('woman', [top, boots], twin)).toBe(
      v15.buildRenderPrompt('woman', [top, boots], twin),
    );
  });
});
