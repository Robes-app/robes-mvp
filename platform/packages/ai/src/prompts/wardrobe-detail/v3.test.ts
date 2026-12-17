import { describe, expect, it } from 'vitest';
import * as v2 from './v2';
import { buildUser, LENGTH_RULE, VERSION } from './v3';

const piece = { label: 'Black ribbed turtleneck top', category: 'Tops' };

describe('wardrobe-detail v3 — the re-read carries the LENGTH rule (Jenny, 7 Dec)', () => {
  it('asks the shape and detail under the LENGTH rule, before the blank answer', () => {
    expect(VERSION).toBe(3);
    const need = { shape: true, detail: true, colour: false };
    const u = buildUser(piece, need);
    expect(u).toContain(LENGTH_RULE);
    expect(u.indexOf(LENGTH_RULE)).toBeLessThan(u.indexOf('If you cannot see'));
    expect(u.replace(`\n${LENGTH_RULE}`, '')).toBe(v2.buildUser(piece, need));
  });

  it('names no field it does not ask for', () => {
    expect(LENGTH_RULE).not.toMatch(/"(defining_detail|silhouette_fit|label)"/);
  });

  it('leaves a colour-only re-read as v2 asked it', () => {
    const need = { shape: false, detail: false, colour: true };
    expect(buildUser(piece, need)).toBe(v2.buildUser(piece, need));
  });
});
