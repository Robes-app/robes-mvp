import { describe, expect, it } from 'vitest';
import { FEATURE, fakeOutput, Output, SYSTEM, USER, VERSION } from './v1';

describe('twin-check v1 — a twin is kept only in the base layer (Annie, 17 Dec 2026)', () => {
  it('is its own feature and version', () => {
    expect(FEATURE).toBe('avatar.twin.check');
    expect(VERSION).toBe(1);
  });

  it('asks one yes or no about the base layer', () => {
    expect(Object.keys(Output.shape)).toEqual(['base_layer_only']);
    expect(Output.safeParse(fakeOutput()).success).toBe(true);
    expect(SYSTEM).toContain('only a plain base layer');
  });

  it('names what she was drawn in, so it counts as dressed', () => {
    for (const w of ['cardigan', 'jeans', 'trousers', 'necklace', 'shoes', 'denim']) {
      expect(USER).toContain(w);
    }
  });
});
