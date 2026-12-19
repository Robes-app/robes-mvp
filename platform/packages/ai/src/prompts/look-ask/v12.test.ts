import { describe, expect, it } from 'vitest';
import * as v11 from './v11';
import { type AskContext, buildSystem, VERSION, WORN_HIDDEN } from './v12';

const ctx: AskContext = {
  gender: 'woman',
  styleDna: {},
  styleIcons: [],
  pool: { kind: 'wardrobe', items: [] },
  rack: [
    {
      name: 'Pink ribbed knit camisole',
      category: 'Tops',
      owned: true,
      keep: false,
      was: null,
      styled: null,
    },
    {
      name: 'Green ribbed crew neck jumper',
      category: 'Tops',
      owned: true,
      keep: false,
      was: null,
      styled: null,
    },
  ],
  context: null,
  thread: [],
};

describe('look-ask v12 — a piece worn but not seen (Annie, 19 Dec 2026)', () => {
  it('is version 12, v11 with the hidden rule after it', () => {
    expect(VERSION).toBe(12);
    expect(buildSystem(ctx)).toBe(`${v11.buildSystem(ctx)}\n${WORN_HIDDEN}`);
  });

  it('asks for a styled note starting "hidden", and keeps a shirt collar that shows', () => {
    expect(WORN_HIDDEN).toContain('"hidden under the jumper"');
    expect(WORN_HIDDEN).toContain('is not hidden');
  });

  it('un-hides a piece she asks to see, and keeps each note to its own look', () => {
    expect(WORN_HIDDEN).toContain('"show the camisole"');
    expect(WORN_HIDDEN).toContain('without "hidden"');
    expect(WORN_HIDDEN).toContain('A note is for this look only');
  });
});
