import { describe, expect, it } from 'vitest';
import {
  categoryFromWords,
  defaultTagsFor,
  itemTypesOf,
  resolveTaxonomy,
  sheetCategories,
  subcategoriesOf,
  TAXONOMY_GROUPS,
  tagDefaultRows,
  taxonomyPromptBlock,
  taxonomyRows,
} from './index';

describe('taxonomy', () => {
  it('matches the 2026-07-31 sheet shape', () => {
    expect(TAXONOMY_GROUPS).toHaveLength(64);
    expect(taxonomyRows()).toHaveLength(350);
    expect(new Set(TAXONOMY_GROUPS.map((g) => g.l2)).size).toBe(55);
    expect(new Set(TAXONOMY_GROUPS.map((g) => g.sheetL1)).size).toBe(14);
  });

  it('has unique (l2, l3) pairs, the table primary key', () => {
    const keys = taxonomyRows().map((r) => `${r.l2}|${r.l3}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('resolves case-insensitively and folds split l2s by l3', () => {
    expect(resolveTaxonomy('jeans', 'MOM JEANS')).toEqual({
      category: 'Bottoms',
      categoryL2: 'Jeans',
      categoryL3: 'Mom jeans',
    });
    expect(resolveTaxonomy('Cardigans', 'Cardigan coat / coatigan')?.category).toBe('Outerwear');
    expect(resolveTaxonomy('Cardigans', 'Cropped cardigan')?.category).toBe('Tops');
  });

  it('degrades an unknown l3 to the l2 and rejects an unknown l2', () => {
    expect(resolveTaxonomy('Jeans', 'Hovercraft')).toEqual({
      category: 'Bottoms',
      categoryL2: 'Jeans',
      categoryL3: null,
    });
    expect(resolveTaxonomy('Spacesuits', 'x')).toBeNull();
  });

  it('builds the prompt block one line per group', () => {
    expect(taxonomyPromptBlock().split('\n')).toHaveLength(64);
  });
});

describe('tag defaults', () => {
  it('emits the 71 seed rows the legacy trigger used', () => {
    const rows = tagDefaultRows();
    expect(rows).toHaveLength(71);
    expect(rows[0]).toEqual({
      sheetL1: 'Tops',
      l2: null,
      seasonBand: 'year_round',
      wearSlugs: ['everyday'],
    });
  });

  it('applies l2 overrides and legacy fallbacks', () => {
    expect(defaultTagsFor('Outerwear', 'Blazers')).toEqual({
      wear: ['work', 'everyday'],
      band: 'year_round',
    });
    expect(defaultTagsFor('Outerwear', 'Coats')?.band).toBe('autumn_winter');
    expect(defaultTagsFor('Swimwear')).toEqual({ wear: ['travel'], band: 'spring_summer' });
    expect(defaultTagsFor('Other')).toBeNull();
  });
});

describe('the picker levels', () => {
  it('walks Category › Subcategory › Item type, in the sheet order', () => {
    const cats = sheetCategories();
    expect(cats[0]).toBe('Tops');
    expect(new Set(cats).size).toBe(cats.length);
    const subs = subcategoriesOf('Tops');
    expect(subs).toContain('T-shirts & tees');
    expect(itemTypesOf('T-shirts & tees')).toContain('Crew neck t-shirt');
    // A pick resolves to the legacy category the column still carries.
    expect(resolveTaxonomy('T-shirts & tees', 'Crew neck t-shirt')).toEqual({
      category: 'Tops',
      categoryL2: 'T-shirts & tees',
      categoryL3: 'Crew neck t-shirt',
    });
    expect(subcategoriesOf('Nothing')).toEqual([]);
  });
});

describe('categoryFromWords', () => {
  it('keeps a category of ours', () => {
    expect(categoryFromWords('Shoes', 'Black wool coat')).toBe('Shoes');
    expect(categoryFromWords('outerwear', 'Anything')).toBe('Outerwear');
  });
  it('reads a proposed coat filed as Other as outerwear (19 Nov)', () => {
    expect(categoryFromWords('Other', 'Oversized wool-blend coat')).toBe('Outerwear');
    expect(categoryFromWords('Coats', 'Camel wrap')).toBe('Outerwear');
    expect(categoryFromWords('', 'Off-white trail running trainers')).toBe('Shoes');
  });
  it('reads a category said in the singular, or in a plain word of its own (16 Dec)', () => {
    expect(categoryFromWords('top', 'Ivory top')).toBe('Tops');
    expect(categoryFromWords('bottom', 'Black velvet trousers')).toBe('Bottoms');
    expect(categoryFromWords('Trousers', 'Black velvet trousers')).toBe('Bottoms');
    expect(categoryFromWords('dress', 'Rust midi')).toBe('Dresses');
    expect(categoryFromWords('constructor', 'Something')).toBe('Other');
  });

  it.each([
    ['Pleated Wide-Leg Trousers', 'Bottoms'],
    ['Cropped pants', 'Bottoms'],
    ['Linen shorts', 'Bottoms'],
    ['Silk slip dress', 'Dresses'],
    ['Beach trousers', 'Other'],
    ['Swim shorts', 'Other'],
  ])('a name ending on a plain garment word says its category: %s', (name, category) => {
    expect(categoryFromWords('', name)).toBe(category);
    expect(categoryFromWords('anchor', name)).toBe(category);
  });
  it('decides nothing from a word filed under two categories', () => {
    expect(categoryFromWords('Other', 'Black top')).toBe('Other');
    expect(categoryFromWords('nonsense', 'Something')).toBe('Other');
  });
});
