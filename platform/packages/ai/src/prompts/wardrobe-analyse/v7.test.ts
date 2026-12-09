import { describe, expect, it } from 'vitest';
import * as v6 from './v6';
import { buildUser, fakeOutput, LENGTH_RULE, toPiece, VERSION } from './v7';

describe('wardrobe-analyse v7 — a length only where the hem shows on a body (Jenny, 7 Dec)', () => {
  it('adds the LENGTH rule after the worn rule, and nothing else', () => {
    expect(VERSION).toBe(7);
    const u = buildUser();
    expect(u).toContain(`${v6.WORN_RULE}${LENGTH_RULE}`);
    expect(u.replace(LENGTH_RULE, '')).toBe(v6.buildUser());
  });

  it('files the piece under version 7', () => {
    expect(toPiece(fakeOutput()).itemDna.prompt_version).toBe(7);
  });
});
