import { describe, expect, it } from 'vitest';
import * as v7 from './v7';
import { type AskContext, buildSystem, fakeOutput, lengthsOf, Output, VERSION } from './v8';

const ctx = (rack: AskContext['rack']): AskContext => ({
  gender: 'woman',
  styleDna: {},
  styleIcons: [],
  pool: { kind: 'wardrobe', items: [] },
  rack,
  context: null,
  thread: [],
});
const skirt = {
  name: 'Navy satin midi skirt',
  category: 'Bottoms',
  owned: true,
  keep: false,
  was: null,
  styled: null,
  lengths: ['mini', 'knee', 'midi', 'ankle', 'floor'],
};
const wish = { ...skirt, name: 'Black maxi skirt', owned: false, lengths: undefined };

describe('look-ask v8 — a length she gives her piece is kept on it (Jenny, 7 Dec)', () => {
  it('lists her pieces’ own choices after v7’s system, and none for a proposal', () => {
    expect(VERSION).toBe(8);
    const c = ctx([skirt, wish]);
    const s = buildSystem(c);
    expect(s.startsWith(v7.buildSystem(c))).toBe(true);
    const block = s.slice(s.indexOf('HOW LONG HER PIECES ARE'));
    expect(block).toContain('[0] mini, knee, midi, ankle, floor');
    expect(block).not.toContain('[1] ');
  });

  it('says "lengths" is empty when no piece has choices', () => {
    expect(buildSystem(ctx([wish]))).toContain('"lengths" is always [].');
  });

  it('keeps only a choice of her own piece’s, once per row', () => {
    const c = ctx([skirt, wish]);
    const out = Output.parse({
      ...fakeOutput('', ''),
      lengths: [
        { i: 0, length: 'ankle' },
        { i: 0, length: 'floor' },
        { i: 1, length: 'ankle' },
        { i: 0, length: 'cropped' },
        { i: 9, length: 'ankle' },
      ],
    });
    expect(lengthsOf(out, c)).toEqual([{ i: 0, length: 'ankle' }]);
  });
});
