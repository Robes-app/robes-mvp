import { describe, expect, it } from 'vitest';
import * as v16 from './v16';
import { buildImagePrompt, VERSION } from './v17';

const opts = (pieces: Parameters<typeof buildImagePrompt>[0]['pieces']) => ({
  wearer: 'woman' as const,
  mode: 'dress-me' as const,
  fallback: false,
  pieceLabel: null,
  hasModel: true,
  hasFace: true,
  figure: 'a slim frame.',
  hasPiecePhoto: false,
  styleIcons: [],
  brief: null,
  way: { title: 'Saturday', eyebrow: 'Weekend', scene: '' },
  setting: 'studio' as const,
  pieces,
});
const jumper = { name: 'Navy jumper', category: 'Tops', color: 'Navy', brand: '', hasImage: true };
const jeans = {
  name: 'White jeans',
  category: 'Bottoms',
  color: 'White',
  brand: '',
  hasImage: false,
};

describe('style-piece v17 — how a piece is worn rides the frame’s garment line', () => {
  it('says it last on that piece’s line, over its photograph', () => {
    expect(VERSION).toBe(17);
    const p = buildImagePrompt(
      opts([{ ...jumper, styled: '  thrown over\n the shoulders ' }, jeans]),
    );
    const lines = p.split('\n').filter((l) => l.startsWith('- '));
    expect(lines[0]).toMatch(
      /How it is worn in this look: thrown over the shoulders\. This overrides how it is worn in its photograph/,
    );
    expect(lines[0]?.endsWith('draw it worn this way.')).toBe(true);
    expect(lines[1]).not.toContain('How it is worn');
  });

  it('is v16 when no piece has a note', () => {
    const pieces = [jumper, { ...jeans, styled: '  ' }];
    expect(buildImagePrompt(opts(pieces))).toBe(v16.buildImagePrompt(opts(pieces)));
  });
});
