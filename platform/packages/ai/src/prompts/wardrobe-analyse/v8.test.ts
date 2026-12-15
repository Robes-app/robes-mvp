import { describe, expect, it } from 'vitest';
import * as v7 from './v7';
import { buildUser, fakeOutput, SCREENSHOT_RULE, toPiece, VERSION } from './v8';

describe('wardrobe-analyse v8 — a screenshot is read from its main photo (Sydney tester, 13 Dec)', () => {
  it('adds the SCREENSHOT rule after the LENGTH rule, and nothing else', () => {
    expect(VERSION).toBe(8);
    const u = buildUser();
    expect(u).toContain(`${v7.LENGTH_RULE}${SCREENSHOT_RULE}`);
    expect(u.replace(SCREENSHOT_RULE, '')).toBe(v7.buildUser());
    expect(SCREENSHOT_RULE).toContain('"more like this"');
  });

  it('files the piece under version 8', () => {
    expect(toPiece(fakeOutput()).itemDna.prompt_version).toBe(8);
  });
});
