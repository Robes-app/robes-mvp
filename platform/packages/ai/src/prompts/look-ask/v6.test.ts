import { describe, expect, it } from 'vitest';
import * as v5 from './v5';
import {
  type AskContext,
  buildSystem,
  MAX_OUTPUT_TOKENS,
  normaliseAnswer,
  Output,
  VERSION,
} from './v6';

const ctx: AskContext = {
  gender: 'woman',
  styleDna: {},
  styleIcons: [],
  pool: { kind: 'wardrobe', items: [] },
  rack: [
    {
      name: 'Grey pleated wide-leg trousers',
      category: 'Bottoms',
      owned: true,
      keep: true,
      was: null,
      styled: null,
    },
  ],
  context: {},
  thread: [],
};

describe('look-ask v6', () => {
  it('is version 6', () => {
    expect(VERSION).toBe(6);
  });

  it('leaves room past the 2,384 output tokens that cut two production asks off mid-JSON', () => {
    expect(MAX_OUTPUT_TOKENS).toBe(6000);
    expect(MAX_OUTPUT_TOKENS).toBeGreaterThan(v5.MAX_OUTPUT_TOKENS);
  });

  it('is v5 with one rule added: a piece drawn wrong is corrected as "styled", never refused', () => {
    const system = buildSystem(ctx);
    expect(system.startsWith(v5.buildSystem(ctx))).toBe(true);
    expect(system).toContain('THE PICTURE GOT A PIECE WRONG');
    expect(system).toContain('Intent "styled" on that piece');
    expect(system).toContain('Never answer that a piece she owns cannot be changed.');
  });

  it('carries the correction on the piece she owns, anchored or not, and swaps nothing', () => {
    const answer = normaliseAnswer(
      Output.parse({
        intent: 'styled',
        reply: '',
        swaps: [],
        back: [],
        styled: [{ i: 0, note: 'full length, to the shoe' }],
        draft: '',
        rule: '',
        follow_up: '',
      }),
      ctx,
    );
    expect(answer.intent).toBe('styled');
    expect(answer.styled).toEqual([{ i: 0, note: 'full length, to the shoe' }]);
    expect(answer.swaps).toEqual([]);
  });
});
