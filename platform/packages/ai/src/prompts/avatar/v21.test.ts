import type { TwinSpec } from '@robes/core/avatar';
import { describe, expect, it } from 'vitest';
import * as v20 from './v20';
import { buildRenderPrompt, buildTwinPrompt, buildTwinPromptPlain, VERSION } from './v21';

const spec = (bust: number, over: Partial<TwinSpec> = {}): TwinSpec => ({
  gender: 'woman',
  heightCm: 166,
  sizeUk: 12,
  stops: { shoulders: 0, bust: bust as TwinSpec['stops']['bust'], hips: 0, waist: 0 },
  waistDiff: 20,
  age: 35,
  skin: 3,
  hair: 1,
  skinSet: false,
  hairSet: false,
  hasFace: true,
  ...over,
});

describe('avatar v21 — a smaller bust is never named in her twin (18 Dec 2026)', () => {
  it('is version 21', () => {
    expect(VERSION).toBe(21);
  });

  it.each([
    [-1, 'a slight, narrow upper body'],
    [-2, 'a very slight, narrow upper body'],
  ])('draws bust %i as the shape of her upper body', (bust, words) => {
    const p = buildTwinPrompt(spec(bust));
    expect(p).toContain(`average frame, ${words}, a clearly defined waist`);
    expect(p).not.toContain('bust');
  });

  it('is v20 to the letter otherwise: a full bust, no bust, a man, and every render', () => {
    for (const s of [spec(0), spec(1), spec(2), spec(-1, { gender: 'man' })]) {
      expect(buildTwinPrompt(s)).toBe(v20.buildTwinPrompt(s));
    }
    expect(buildRenderPrompt).toBe(v20.buildRenderPrompt);
  });

  it('has a plain twin with nothing said of her bust, for the one ask after a refusal', () => {
    expect(buildTwinPromptPlain(spec(2))).toBe(v20.buildTwinPrompt(spec(0)));
    expect(buildTwinPromptPlain(spec(-1))).not.toContain('upper body');
  });
});
