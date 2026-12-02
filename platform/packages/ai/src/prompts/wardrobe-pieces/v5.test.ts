import { describe, expect, it } from 'vitest';
import { fakeOutput as fakeAnalyseOutput } from '../wardrobe-analyse/v6';
import {
  alsoMatchesOf,
  buildDetailUser,
  buildFindUser,
  fakeDetailOutput,
  fakeFindOutput,
  findRules,
  stitch,
  toPieces,
  VERSION,
} from './v5';

const CLOSET = [
  { id: 'a', label: 'White running shoes', category: 'Shoes', color: 'White', brand: null },
];

describe('wardrobe-pieces v5: the read in two steps', () => {
  it('asks the first step for the pieces alone: name, category, worn, the box and the match', () => {
    const user = buildFindUser(CLOSET);
    expect(VERSION).toBe(5);
    expect(findRules()).toContain('"label":');
    expect(findRules()).toContain('"category":');
    expect(findRules()).toContain('"worn":');
    expect(user).toContain('"box":');
    expect(user).toContain('[0] White running shoes');
    // The fields each piece's own read writes are not asked here.
    expect(user).not.toContain('"formality":');
    expect(user).not.toContain('"silhouette_fit":');
    expect(user).not.toContain('TAXONOMY:');
  });

  it('points each piece’s own read at it by name and place', () => {
    const user = buildDetailUser({
      label: 'Cream fringe knit',
      category: 'Tops',
      box: { x: 0.3, y: 0.1, w: 0.4, h: 0.25 },
    });
    expect(user).toContain('the tops named "Cream fringe knit"');
    expect(user).toContain('30% from the left and 10% from the top');
    expect(user).toContain('40% wide and 25% tall');
    expect(user).toContain('"formality":');
  });

  it('stitches the steps into one read: the first step’s name, box and match over the fields', () => {
    const found = fakeFindOutput(['Shoes']);
    const details = found.pieces.map((p) => ({
      ...fakeAnalyseOutput(),
      label: `${p.label} (from its own read)`,
      ai_generated_notes: `Notes on ${p.label}`,
    }));
    const out = stitch(found, details);
    expect(out.pieces.map((p) => p.label)).toEqual(found.pieces.map((p) => p.label));
    expect(out.pieces[0]?.ai_generated_notes).toBe(`Notes on ${found.pieces[0]?.label}`);
    expect(out.pieces[2]?.box).toEqual(found.pieces[2]?.box);
    expect(out.pieces[2]?.wardrobe_index).toBe(0);
    const pieces = toPieces(out, CLOSET);
    expect(pieces[2]?.match).toEqual({ pieceId: 'a', confidence: 0.8 });
  });

  it('keeps a piece whose own read failed, with nothing invented', () => {
    const found = fakeFindOutput();
    const out = stitch(found, [null, null, null]);
    expect(out.pieces).toHaveLength(3);
    expect(out.pieces[1]).toMatchObject({
      label: 'Black leggings',
      category: 'Bottoms',
      brand: '',
    });
    expect(out.pieces[1]?.ai_generated_notes).toBe('');
  });

  it('reads nothing when the first step saw no piece', () => {
    expect(stitch({ no_item_detected: true, pieces: [] }, [])).toEqual({
      no_item_detected: true,
      pieces: [],
    });
  });

  it('names its offline detail by the piece it was asked for', () => {
    expect(
      fakeDetailOutput(
        buildDetailUser({
          label: 'Grey coat',
          category: 'Outerwear',
          box: { x: 0, y: 0, w: 1, h: 1 },
        }),
      ).label,
    ).toBe('Grey coat');
  });
});

describe('her next likeliest pieces (Looks like your…, from PR 281)', () => {
  const closet = [
    { id: 'a', label: 'White running shoes', category: 'Shoes', color: 'White', brand: null },
    { id: 'b', label: 'White trail runners', category: 'Shoes', color: 'White', brand: null },
    { id: 'c', label: 'White tennis shoes', category: 'Shoes', color: 'White', brand: null },
  ];
  it('asks the first step for them', () => {
    expect(buildFindUser(closet)).toContain('"also_indexes":');
  });
  it('reads them against her numbered list, the match and unknown numbers left out', () => {
    const found = fakeFindOutput(['Shoes']);
    const shoes = found.pieces[2];
    if (!shoes) throw new Error('fixture');
    shoes.also_indexes = [1, 0, 9];
    const pieces = toPieces(stitch(found, [null, null, null]), closet);
    expect(alsoMatchesOf(found, pieces, closet)).toEqual([[], [], ['b']]);
  });
});
