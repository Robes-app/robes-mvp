import { describe, expect, it } from 'vitest';
import { SCREENSHOT_RULE } from '../wardrobe-analyse/v8';
import * as v6 from './v6';
import { buildDetailUser, buildFindUser, VERSION } from './v7';

const piece = {
  label: 'White broderie crop top',
  category: 'Tops' as const,
  box: { x: 0.3, y: 0.1, w: 0.4, h: 0.3 },
};

describe('wardrobe-pieces v7 — both steps read a screenshot from its main photo (13 Dec)', () => {
  it('finds pieces under the SCREENSHOT rule', () => {
    expect(VERSION).toBe(7);
    const u = buildFindUser([]);
    expect(u).toContain(SCREENSHOT_RULE);
    expect(u.replace(SCREENSHOT_RULE, '')).toBe(v6.buildFindUser([]));
  });

  it('reads each piece under the SCREENSHOT rule', () => {
    const u = buildDetailUser(piece);
    expect(u).toContain(SCREENSHOT_RULE);
    expect(u.replace(SCREENSHOT_RULE, '')).toBe(v6.buildDetailUser(piece));
  });
});
