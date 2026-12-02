import { describe, expect, it } from 'vitest';
import * as v6 from './v6';
import { type AskContext, buildSystem, normaliseAnswer, Output, VERSION } from './v7';

const ctx: AskContext = {
  gender: 'woman',
  styleDna: {},
  styleIcons: [],
  pool: { kind: 'wardrobe', items: [] },
  rack: [
    {
      name: 'Cream trench coat',
      category: 'Outerwear',
      owned: true,
      keep: false,
      was: null,
      styled: null,
    },
  ],
  context: {},
  thread: [],
};

const out = (over: Partial<Output>): Output =>
  Output.parse({
    intent: 'none',
    reply: '',
    swaps: [],
    back: [],
    styled: [],
    draft: '',
    rule: '',
    follow_up: '',
    ...over,
  });

describe('look-ask v7', () => {
  it('is version 7', () => {
    expect(VERSION).toBe(7);
  });

  it('is v6 with one rule added: her words about the picture are true', () => {
    const system = buildSystem(ctx);
    expect(system.startsWith(v6.buildSystem(ctx))).toBe(true);
    expect(system).toContain('SHE SEES THE PICTURE, ROBES DOES NOT');
    expect(system).toContain('never answer that something is not so');
    expect(system).toContain('is intent "picture", the note saying it should not be there');
  });

  it('carries something drawn on no row as a picture note, changing nothing on the look', () => {
    const answer = normaliseAnswer(
      out({ intent: 'picture', picture: 'no top under the trench coat' }),
      ctx,
    );
    expect(answer.intent).toBe('picture');
    expect(answer.picture).toBe('no top under the trench coat');
    expect(answer.swaps).toEqual([]);
  });
});
