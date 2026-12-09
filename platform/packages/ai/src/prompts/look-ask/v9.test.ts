import { describe, expect, it } from 'vitest';
import * as v8 from './v8';
import { type AskContext, buildSystem, LENGTH_NOT_A_NOTE, VERSION } from './v9';

const ctx = (rack: AskContext['rack']): AskContext => ({
  gender: 'woman',
  styleDna: {},
  styleIcons: [],
  pool: { kind: 'wardrobe', items: [] },
  rack,
  context: null,
  thread: [],
});
const jeans = {
  name: 'Washed black zip-detail jeans',
  category: 'Bottoms',
  owned: true,
  keep: false,
  was: null,
  styled: null,
  lengths: ['cropped', 'ankle', 'full'],
};

describe('look-ask v9 — a length is never a styled note (Annie, 9 Dec)', () => {
  it('tells it to keep the length out of the note, after v8’s lengths block', () => {
    expect(VERSION).toBe(9);
    const c = ctx([jeans]);
    expect(buildSystem(c)).toBe(`${v8.buildSystem(c)}\n${LENGTH_NOT_A_NOTE}`);
  });

  it('is v8 when no piece of hers has lengths', () => {
    const c = ctx([{ ...jeans, owned: false, lengths: undefined }]);
    expect(buildSystem(c)).toBe(v8.buildSystem(c));
  });
});
