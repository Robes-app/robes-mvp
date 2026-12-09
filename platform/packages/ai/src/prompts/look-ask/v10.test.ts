import { describe, expect, it } from 'vitest';
import * as v9 from './v9';
import { type AskContext, buildSystem, nothingUnder, VERSION } from './v10';

const ctx = (rack: AskContext['rack']): AskContext => ({
  gender: 'woman',
  styleDna: {},
  styleIcons: [],
  pool: { kind: 'wardrobe', items: [] },
  rack,
  context: null,
  thread: [],
});
const row = (name: string, category: string) => ({
  name,
  category,
  owned: true,
  keep: false,
  was: null,
  styled: null,
});
const trench = row('Taupe tailored trench coat', 'Outerwear');
const trousers = row('Grey pleated wide-leg trousers', 'Bottoms');
const polo = row('Off-white long-sleeve polo top', 'Tops');

describe('look-ask v10 — "wear it open" with nothing under it offers a top (Annie, 9 Dec)', () => {
  it('is version 10', () => {
    expect(VERSION).toBe(10);
  });

  it('adds the rule when the look has a coat and no top', () => {
    const c = ctx([trench, trousers]);
    expect(buildSystem(c)).toBe(`${v9.buildSystem(c)}\n${nothingUnder([trench.name])}`);
    expect(buildSystem(c)).toContain('NOTHING UNDER THE TAUPE TAILORED TRENCH COAT');
    expect(buildSystem(c)).toContain('Shall I add a top?');
  });

  it('is v9 once a top is on the look, or with no coat', () => {
    for (const rack of [[polo, trench, trousers], [trousers]]) {
      const c = ctx(rack);
      expect(buildSystem(c)).toBe(v9.buildSystem(c));
    }
  });
});
