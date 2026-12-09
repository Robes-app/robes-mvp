import { describe, expect, it } from 'vitest';
import { LENGTH_RULE } from '../wardrobe-analyse/v7';
import * as v5 from './v5';
import { buildDetailUser, buildFindUser, VERSION } from './v6';

const piece = {
  label: 'Navy satin skirt',
  category: 'Bottoms' as const,
  box: { x: 0.1, y: 0.1, w: 0.5, h: 0.8 },
};

describe('wardrobe-pieces v6 — both steps carry the LENGTH rule (Jenny, 7 Dec)', () => {
  it('names pieces under the LENGTH rule', () => {
    expect(VERSION).toBe(6);
    const u = buildFindUser([]);
    expect(u).toContain(LENGTH_RULE);
    expect(u.replace(LENGTH_RULE, '')).toBe(v5.buildFindUser([]));
  });

  it('reads each piece’s shape and detail under the LENGTH rule', () => {
    const u = buildDetailUser(piece);
    expect(u).toContain(LENGTH_RULE);
    expect(u.replace(LENGTH_RULE, '')).toBe(v5.buildDetailUser(piece));
  });
});
