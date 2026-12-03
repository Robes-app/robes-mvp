import { describe, expect, it } from 'vitest';
import * as v14 from './v14';
import {
  BASE_LAYER_NOT_CLOTHING,
  buildFrameRenderPrompt,
  buildRenderPrompt,
  buildTwinPrompt,
  NOTED_EXPRESSION,
  SAME_EXPRESSION,
  VERSION,
} from './v15';

const blazer = {
  name: 'Black velvet blazer',
  category: 'Outerwear',
  color: 'Black',
  brand: 'M&S',
  hasImage: true,
};
const shoes = { name: 'Mary Janes', category: 'Shoes', color: 'Taupe', hasImage: false };
const gown = { name: 'Pale yellow balloon sleeve gown', category: 'Dresses', hasImage: true };
const twin = { face: true, figure: 'a slim frame.' };

describe('avatar v15 — the base layer is never clothing, her expression holds (Dec 2026)', () => {
  it('is version 15', () => {
    expect(VERSION).toBe(15);
  });

  // Annie, 3 Dec: a brown camisole under a velvet blazer once the shoes were changed.
  it('keeps the base layer out of an outfit, on the render and the frame redraw', () => {
    for (const p of [
      buildRenderPrompt('woman', [blazer, shoes], twin),
      buildFrameRenderPrompt('woman', [blazer, shoes], null, twin),
    ]) {
      expect(p).toContain(
        `NOTHING UNLISTED: her outfit is exactly the listed pieces. ${BASE_LAYER_NOT_CLOTHING}`,
      );
      expect(p).toContain('her bare skin shows');
    }
  });

  // Liberty, 2 Dec: a nude panel in a deep-V gown, asked "worn over the plain fitted base layer".
  it('no longer asks one piece to be worn over the base layer', () => {
    const p = buildRenderPrompt('woman', [gown]);
    expect(v14.buildRenderPrompt('woman', [gown])).toContain(
      'worn over the plain fitted base layer',
    );
    expect(p).not.toContain('worn over the plain fitted base layer');
    expect(p).toContain('never shows under or through it');
  });

  // Annie, 3 Dec: her calm portrait smiled broadly after a redraw for new shoes.
  it('holds her expression on every render and frame redraw, before the framing', () => {
    for (const p of [
      buildRenderPrompt('woman', [blazer, shoes], twin),
      buildRenderPrompt('man', [blazer]),
      buildFrameRenderPrompt('woman', [blazer], null, undefined),
    ]) {
      expect(p.match(new RegExp(SAME_EXPRESSION, 'g'))).toHaveLength(1);
      expect(p.indexOf(SAME_EXPRESSION)).toBeLessThan(p.indexOf('FULL-LENGTH FRAMING'));
    }
  });

  // Annie, 3 Dec: a smile when she asks for one, never ad hoc.
  it('draws the expression her note on the picture asks for, and only then', () => {
    for (const p of [
      buildRenderPrompt('woman', [blazer, shoes], twin, 'make her smile'),
      buildFrameRenderPrompt('woman', [blazer, shoes], 'make her smile', twin),
    ]) {
      expect(p).toContain(NOTED_EXPRESSION);
      expect(p).not.toContain(SAME_EXPRESSION);
      expect(p).toContain('make her smile');
    }
    expect(buildRenderPrompt('woman', [blazer], twin, null)).not.toContain(NOTED_EXPRESSION);
  });

  it('changes nothing else: the v14 prompt with only these lines added', () => {
    const p = buildRenderPrompt('woman', [blazer, shoes], twin);
    const back = p.replace(` ${BASE_LAYER_NOT_CLOTHING}`, '').replace(`${SAME_EXPRESSION} `, '');
    expect(back).toBe(v14.buildRenderPrompt('woman', [blazer, shoes], twin));
  });

  it('leaves the twin draw as v14 drew it', () => {
    expect(buildTwinPrompt).toBe(v14.buildTwinPrompt);
  });
});
