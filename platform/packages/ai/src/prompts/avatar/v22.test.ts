import { describe, expect, it } from 'vitest';
import * as v21 from './v21';
import { buildFrameRenderPrompt, buildRenderPrompt, isHidden, VERSION } from './v22';

// Annie, 19 Dec 2026: a side zip drawn centre front, a coat's sleeves cut short to show a jumper's
// cuffs, a camisole meant to be unseen drawn over the jumper.
const pieces = [
  {
    name: 'Beige marl chunky knit jumper',
    category: 'Tops',
    hasImage: false,
    detail: 'Mismatched contrast ribbed cuffs',
  },
  {
    name: 'Black leather flared trousers',
    category: 'Bottoms',
    hasImage: false,
    detail: 'Side exposed silver zip closure',
  },
  { name: 'Camel wool-blend longline coat', category: 'Outerwear', hasImage: false },
];

describe('avatar v22 — drawn as really worn', () => {
  const prompt = buildRenderPrompt('woman', pieces, { face: false, figure: 'an average frame.' });

  it('is version 22', () => {
    expect(VERSION).toBe(22);
  });

  it('keeps a defining detail where it sits on the garment', () => {
    expect(prompt).toContain('a detail at the side or back stays at the side or back');
    expect(prompt.match(/never moved to be seen/g)).toHaveLength(2);
  });

  it('never cuts or opens a layer to show what is under it; a coat’s sleeves are full length', () => {
    expect(prompt).toContain('no garment cut, shortened, opened or made sleeveless');
    expect(prompt).toContain('sleeves are full length and cover the sleeves beneath');
    expect(prompt).not.toContain('each layer clearly visible where it shows');
  });

  it('changes nothing else in v21’s prompt', () => {
    const was = v21.buildRenderPrompt('woman', pieces, {
      face: false,
      figure: 'an average frame.',
    });
    expect(prompt.split('\n').length).toBe(was.split('\n').length);
    expect(prompt.split('\n')[0]).toBe(was.split('\n')[0]);
  });

  it('says the same in a frame', () => {
    const frame = buildFrameRenderPrompt('woman', pieces);
    expect(frame).not.toContain('each layer clearly visible where it shows');
  });
});

describe('avatar v22 — isHidden', () => {
  it('is true for a piece worn but not seen', () => {
    for (const note of [
      'hidden under the jumper',
      'underneath, not visible',
      'worn under, not seen',
      'out of sight',
      "doesn't show",
    ])
      expect(isHidden(note)).toBe(true);
  });

  it('is false for a piece under another that still shows, or no note', () => {
    for (const note of [
      'under the jumper',
      'under the shirt, showing at the neckline',
      'tucked in',
      'worn open',
      null,
      undefined,
      '',
    ])
      expect(isHidden(note)).toBe(false);
  });
});
