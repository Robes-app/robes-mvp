import { describe, expect, it } from 'vitest';
import {
  anchoredRender,
  buildFrameRenderPrompt,
  buildRenderPrompt,
  canAnchor,
  changesSince,
  IS_A_DRESS,
  namedTopFiledDress,
  needsFresh,
  pairLine,
  VERSION,
} from './v20';

const twin = { face: true, figure: 'a slim frame.' };
// A Sydney tester, 13 Dec 2026: the read described a blouse from Pinterest's "more like this" row.
const top = {
  name: 'White short-sleeve collared blouse',
  category: 'Tops',
  hasImage: true,
  ownPhoto: true,
  shape: ['Boxy', 'Short-sleeve', 'Puff sleeves'],
  detail: 'Rounded Peter Pan collar',
};
const trousers = { name: 'Black wide-leg trousers', category: 'Bottoms', hasImage: true };
// Abby, 12 Dec 2026: one sandal on her foot, the other on the floor.
const sandals = { name: 'Harbor Platform Sandal', category: 'Shoes', hasImage: true };
// Abby, 12 Dec 2026: filed as a dress, named a top.
const cami = {
  name: 'Black camisole top with fish embroidery',
  category: 'Dresses',
  hasImage: true,
};

describe('avatar v20 — shoes are a pair, a dress is a dress (14 Dec 2026)', () => {
  it('is version 20', () => {
    expect(VERSION).toBe(20);
  });

  it('wears shoes as the pair, one on each foot, and never reads open shoes as barefoot', () => {
    const p = buildRenderPrompt('woman', [cami, sandals], twin);
    const line = p.split('\n').find((l) => l.includes('Harbor Platform Sandal')) ?? '';
    expect(line).toContain(pairLine('woman'));
    expect(p).not.toContain('in open shoes her feet are bare.');
    expect(p).toContain('her bare feet are in the shoes');
    expect(buildRenderPrompt('man', [sandals], twin)).toContain('He wears the pair');
  });

  it('draws a dress as a dress whatever its name says', () => {
    expect(namedTopFiledDress(cami)).toBe(true);
    expect(namedTopFiledDress({ name: 'Black slip dress', category: 'Dresses' })).toBe(false);
    expect(namedTopFiledDress({ name: 'Black camisole top', category: 'Tops' })).toBe(false);
    const p = buildRenderPrompt('woman', [cami, sandals], twin);
    const line = p.split('\n').find((l) => l.includes('fish embroidery')) ?? '';
    expect(line).toContain(IS_A_DRESS);
  });

  it('rewrites the frame prompt the same way', () => {
    const p = buildFrameRenderPrompt('woman', [top, sandals], null, twin);
    expect(p).toContain(pairLine('woman'));
  });
});

describe('avatar v20 — the anchored redraw', () => {
  const dress = { key: 'd', name: 'Berry pink tiered cami dress', category: 'Dresses' };
  const clutch = { key: 'c', name: 'Raffia clutch', category: 'Bags' };
  const shell = { key: 's', name: 'Woven straw shell handbag', category: 'Bags' };
  const scarf = { key: 'n', name: 'Green silk scarf necklace', category: 'Accessories' };

  it('names a swap, an addition, a removal and a styling change', () => {
    expect(changesSince([dress, clutch], [dress, shell])).toEqual([
      'the Raffia clutch is replaced by the Woven straw shell handbag.',
    ]);
    expect(changesSince([dress], [dress, scarf])).toEqual([
      'the Green silk scarf necklace is added.',
    ]);
    expect(changesSince([dress, scarf], [dress])).toEqual([
      'the Green silk scarf necklace is taken off, and nothing takes its place.',
    ]);
    expect(changesSince([dress], [{ ...dress, styled: 'belted at the waist' }])).toEqual([
      'the Berry pink tiered cami dress is now worn belted at the waist.',
    ]);
    expect(changesSince([{ ...dress, styled: 'belted' }], [dress])).toEqual([
      'the Berry pink tiered cami dress is worn as it is made.',
    ]);
  });

  it('finds nothing changed in the same rack, in any order', () => {
    expect(changesSince([dress, clutch], [clutch, dress])).toEqual([]);
  });

  it('puts the anchor before NOTHING UNLISTED, with every change since the picture', () => {
    const base = buildRenderPrompt('woman', [top, trousers, sandals], twin);
    const p = anchoredRender(base, 6, ['the A is added.', 'the B is taken off.']);
    expect(p.indexOf('IMAGE 6 is the picture of this look')).toBeLessThan(
      p.indexOf('NOTHING UNLISTED:'),
    );
    expect(p).toContain('only this has changed: the A is added. the B is taken off.');
    expect(p).toContain('come from IMAGE 1 alone');
    expect(p.replace(/IMAGE 6 is the picture[\s\S]*?stays done up\)\. /, '')).toBe(base);
  });

  it('cannot anchor a one-piece prompt, which has no NOTHING UNLISTED line', () => {
    expect(canAnchor(buildRenderPrompt('woman', [top, trousers, sandals], twin))).toBe(true);
    expect(canAnchor(buildRenderPrompt('woman', [top], twin))).toBe(false);
  });

  it('throws when there is nowhere to anchor', () => {
    expect(() => anchoredRender('no list here', 2, ['x'])).toThrow();
  });
});

// Annie, 19 Dec 2026: her jumper, set to cropped, stayed long on a redraw.
describe('avatar v20 — a length changed since the picture draws fresh', () => {
  const skirt = { key: 'skirt', name: 'Green patent leather mini skirt', category: 'Bottoms' };
  const jumper = { key: 'jumper', name: 'Green ribbed crew neck jumper', category: 'Tops' };
  const coat = { key: 'coat', name: 'Camel wool coat', category: 'Outerwear' };

  it('draws fresh when a piece’s length changed since the picture', () => {
    expect(needsFresh([jumper, skirt], [{ ...jumper, length: 'cropped' }, skirt])).toBe(true);
    expect(needsFresh([{ ...jumper, length: 'cropped' }], [jumper])).toBe(true);
  });

  it('edits the picture when no length changed', () => {
    const cropped = { ...jumper, length: 'cropped' };
    expect(needsFresh([cropped, skirt], [cropped, skirt])).toBe(false);
    expect(needsFresh([jumper, skirt], [jumper, skirt, coat])).toBe(false);
  });
});
