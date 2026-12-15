import { describe, expect, it } from 'vitest';
import * as v10 from './v10';
import { type AskContext, buildSystem, DRAWING_SLIP, VERSION } from './v11';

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
const look = [
  row('Berry pink tiered cami dress', 'Dresses'),
  row('Harbor Platform Sandal', 'Shoes'),
];

describe('look-ask v11 — a slip in the drawing is a picture note (Abby, 12 Dec)', () => {
  it('is version 11', () => {
    expect(VERSION).toBe(11);
  });

  it("adds the rule to v10's prompt and changes nothing else", () => {
    const s = buildSystem(ctx(look));
    expect(s).toBe(`${v10.buildSystem(ctx(look))}\n${DRAWING_SLIP}`);
    expect(DRAWING_SLIP).toContain('Intent "picture"');
    expect(DRAWING_SLIP).toContain('"both shoes on her feet"');
    // v6's correction of what a piece really is still goes to "styled".
    expect(s).toContain('THE PICTURE GOT A PIECE WRONG');
  });
});
