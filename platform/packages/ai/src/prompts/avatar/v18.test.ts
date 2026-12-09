import { describe, expect, it } from 'vitest';
import * as v17 from './v17';
import { BARE_SKIN, buildFrameRenderPrompt, buildRenderPrompt, VERSION } from './v18';

const twin = { face: true, figure: 'a slim frame.' };
// Liberty, 9 Dec 2026: refused three times, then a shirt blended into the coat.
const trench = {
  name: 'Taupe tailored trench coat',
  category: 'Outerwear',
  brand: 'Camilla and Marc',
  hasImage: true,
  shape: ['Tailored', 'Structured', 'Longline'],
};
const trousers = { name: 'Grey pleated wide-leg trousers', category: 'Bottoms', hasImage: true };
const loafers = { name: 'Black crocodile embossed loafers', category: 'Shoes', hasImage: true };
// A second tester, 9 Dec: the jacket alone and with trainers, refused three times.
const biker = {
  name: 'Double-breasted leather biker jacket',
  category: 'Outerwear',
  hasImage: true,
};
const polo = { name: 'Off-white long-sleeve polo top', category: 'Tops', hasImage: true };
// Liberty, 2 Dec: the gown v15 was made for.
const gown = { name: 'Pale yellow balloon sleeve gown', category: 'Dresses', hasImage: true };

const FASTENED = /^FASTENED: no top is listed, so .* worn done up/m;

describe('avatar v18 — a coat with nothing under it is drawn done up (9 Dec 2026)', () => {
  it('is version 18', () => {
    expect(VERSION).toBe(18);
  });

  it('draws the coat done up and asks for no bare skin, on the render and the frame redraw', () => {
    for (const p of [
      buildRenderPrompt('woman', [trousers, trench, loafers], twin),
      buildFrameRenderPrompt('woman', [trousers, trench, loafers], null, twin),
    ]) {
      expect(p).toMatch(FASTENED);
      expect(p).toContain('so the Taupe tailored trench coat is worn done up');
      expect(p).not.toContain(BARE_SKIN.trim());
      expect(p).not.toContain('bare skin');
      const lines = p.split('\n');
      const at = lines.findIndex((l) => l.startsWith('FASTENED'));
      expect(lines[at - 1]?.startsWith('- ')).toBe(true);
      expect(lines[at + 1]?.startsWith('- ')).toBe(false);
    }
  });

  it('does the same for one jacket on its own', () => {
    const p = buildRenderPrompt('woman', [biker], twin);
    expect(p).toContain('so the Double-breasted leather biker jacket is worn done up');
  });

  it('holds over a styled note asking for it open', () => {
    const p = buildRenderPrompt('woman', [{ ...trench, styled: 'worn open' }, trousers], twin);
    expect(p).toContain('How it is worn in this look: worn open.');
    expect(p).toContain('however its line above says it is worn');
  });

  it('leaves the look as v17 drew it once a top, dress or swimsuit is on it', () => {
    for (const pieces of [
      [polo, trench, trousers, loafers],
      [gown],
      [gown, trench],
      [trousers, loafers],
    ]) {
      expect(buildRenderPrompt('woman', pieces, twin)).toBe(
        v17.buildRenderPrompt('woman', pieces, twin),
      );
    }
    expect(buildRenderPrompt('woman', [polo, trench], twin)).toContain(BARE_SKIN.trim());
  });

  it('reads a piece drawn from words alone by its name', () => {
    const coat = { name: 'Camel wool coat', hasImage: false };
    expect(buildRenderPrompt('woman', [coat, trousers], twin)).toMatch(FASTENED);
    const tee = { name: 'White cotton t-shirt', hasImage: false };
    expect(buildRenderPrompt('woman', [tee, coat, trousers], twin)).not.toMatch(FASTENED);
  });

  it('counts a cardigan as a layer, not a top', () => {
    const cardigan = { name: 'Navy cardigan', category: 'Tops', hasImage: true };
    expect(buildRenderPrompt('woman', [cardigan, trousers], twin)).toContain(
      'so the Navy cardigan is worn done up',
    );
  });
});
