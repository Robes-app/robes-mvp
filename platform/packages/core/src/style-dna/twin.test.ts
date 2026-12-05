import { describe, expect, it } from 'vitest';
import { BRAND_MARK_ROWS, brandMark, DEFAULT_BRAND_MARK, hasBrandMark } from './brand-marks';
import { buildColorHarmony } from './compose';
import { briefList, styleDnaPromptBlock } from './prompt';
import {
  ageBandLabel,
  archetypeImageKeys,
  BRAND_POOL,
  brandSeed,
  chooseSeason,
  ICON_POOL,
  ICON_SEED,
  iconTag,
  investmentLabel,
  MEN_BRAND_SEED,
  MEN_STYLE_TYPES,
  normName,
  ONBOARDING_BRAND_BASELINE,
  onboardingBrands,
  SEED_WEARERS,
  STYLE_TYPE_DETAILS,
  STYLE_TYPE_NAMES,
  seasonChoices,
  seedWearerOf,
  styleTypeMax,
  styleTypeOf,
  styleTypesFor,
  styleTypesOf,
  TO_MEN_STYLE,
  TO_WOMEN_STYLE,
  WOMEN_BRAND_TIERS,
  WOMEN_STYLE_TYPES,
  wallPool,
  wallRanked,
} from './twin';

describe('the twin vocabulary', () => {
  it('keeps the brand wall deduped and carries Liberty’s names', () => {
    const names = BRAND_POOL.map((n) => n.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(BRAND_POOL).toEqual(expect.arrayContaining(['Zara', 'Chopova Lowena', 'The Row']));
    expect(ICON_POOL.every(([, tag]) => tag.length > 0)).toBe(true);
  });

  it('seeds every style for each wearer from houses on the wall', () => {
    expect(Object.keys(WOMEN_BRAND_TIERS)).toEqual([...WOMEN_STYLE_TYPES]);
    expect(Object.keys(MEN_BRAND_SEED)).toEqual([...MEN_STYLE_TYPES]);
    const pool = new Set(BRAND_POOL.map(normName));
    for (const w of SEED_WEARERS)
      for (const t of styleTypesFor(w)) {
        expect(brandSeed(t, w).length).toBeGreaterThan(0);
        for (const b of brandSeed(t, w)) expect(pool.has(normName(b))).toBe(true);
      }
    expect(Object.keys(ICON_SEED)).toEqual([...MEN_STYLE_TYPES]);
  });

  it('interleaves her houses one tier at a time, so every tier leads', () => {
    expect(brandSeed('Classic', 'woman')).toEqual([
      'M&S Autograph',
      'J.Crew',
      'Ralph Lauren',
      'Zara',
      'Me+Em',
      'Max Mara',
    ]);
    expect(brandSeed('Off Duty', 'woman').slice(-2)).toEqual(['Lululemon', 'Alo']);
    // His houses are today's, and an old name in her set reads as its new style.
    expect(brandSeed('Utility', 'man')).toEqual(MEN_BRAND_SEED.Utility.man);
    expect(brandSeed('Minimal', 'woman')).toEqual(brandSeed('Minimalist', 'woman'));
  });

  it('sets every seeded house in its own wordmark', () => {
    for (const w of SEED_WEARERS)
      for (const t of styleTypesFor(w))
        for (const b of brandSeed(t, w)) expect(hasBrandMark(b), b).toBe(true);
    expect(brandMark(' the  row ').face).toBe('serif');
    expect(brandMark('Nobody Yet')).toEqual(DEFAULT_BRAND_MARK);
  });

  it('keeps every wordmark inside the brand type rules', () => {
    for (const name of [...Object.keys(BRAND_MARK_ROWS), 'Nobody Yet']) {
      const m = brandMark(name);
      if (m.face === 'serif') {
        expect(m.size, name).toBeGreaterThanOrEqual(17);
        expect(m.weight, name).toBeLessThanOrEqual(400);
      } else expect(m.size, name).toBeGreaterThanOrEqual(10);
      if (m.lines) expect(m.lines.join(' '), name).toBe(name);
    }
    expect(brandMark('Comme des Garçons').lines).toEqual(['Comme des', 'Garçons']);
    expect(brandMark('COS').lines).toBeNull();
  });

  it('gives her Liberty’s eight and him and them today’s eight', () => {
    expect(styleTypesFor('woman')).toEqual(WOMEN_STYLE_TYPES);
    expect(styleTypesFor('unspecified')).toEqual(WOMEN_STYLE_TYPES);
    expect(styleTypesFor('man')).toEqual(MEN_STYLE_TYPES);
    expect(styleTypesFor('non_binary')).toEqual(MEN_STYLE_TYPES);
    expect(styleTypeMax('woman')).toBe(3);
    expect(styleTypeMax('man')).toBe(8);
    expect(Object.keys(STYLE_TYPE_DETAILS)).toEqual([...WOMEN_STYLE_TYPES]);
    for (const n of [...WOMEN_STYLE_TYPES, ...MEN_STYLE_TYPES, 'Off-duty', 'Avant-garde'])
      expect(STYLE_TYPE_NAMES).toContain(n);
  });

  it('maps every name into her set, and back into his', () => {
    expect(styleTypesOf([...MEN_STYLE_TYPES], 'woman')).toEqual([
      'Minimalist',
      'Modern',
      'Classic',
      'Avant-Garde',
      'Romantic',
      'Magpie',
      'Tomboy',
      'Off Duty',
    ]);
    expect(styleTypeOf('Off-duty', 'woman')).toBe('Off Duty');
    expect(styleTypeOf('Avant-garde', 'woman')).toBe('Avant-Garde');
    expect(styleTypeOf('Romantic', 'woman')).toBe('Romantic');
    expect(styleTypeOf('Romantic', 'man')).toBe('Bohemian');
    expect(styleTypeOf('Off-duty', 'man')).toBe('Modern');
    expect(styleTypeOf('Magpie', 'non_binary')).toBe('Eclectic');
    expect(styleTypeOf('toString', 'woman')).toBeNull();
    expect(styleTypeOf('off duty', 'woman')).toBeNull();
    // A repeat keeps its first place; an unknown name is dropped.
    expect(styleTypesOf(['Sculptural', 'Avant-Garde', 'Nope', 'Minimal'], 'woman')).toEqual([
      'Avant-Garde',
      'Minimalist',
    ]);
  });

  it('round-trips every current name through the two maps', () => {
    for (const t of WOMEN_STYLE_TYPES) expect(styleTypeOf(TO_MEN_STYLE[t] ?? t, 'woman')).toBe(t);
    for (const t of MEN_STYLE_TYPES) expect(styleTypeOf(TO_WOMEN_STYLE[t] ?? t, 'man')).toBe(t);
  });

  it('names three photographs per style for her, four for him and them', () => {
    expect(archetypeImageKeys('Off Duty', 'woman')).toEqual([
      'woman/off-duty-1',
      'woman/off-duty-2',
      'woman/off-duty-3',
    ]);
    expect(archetypeImageKeys('Avant-Garde', 'unspecified')[0]).toBe('woman/avant-garde-1');
    expect(archetypeImageKeys('Minimal', 'non_binary')).toEqual([
      'non-binary/minimal-1',
      'non-binary/minimal-2',
      'non-binary/minimal-3',
      'non-binary/minimal-4',
    ]);
  });

  it('styles Prefer not to say as a woman', () => {
    expect(seedWearerOf('unspecified')).toBe('woman');
    expect(seedWearerOf(null)).toBe('woman');
    expect(seedWearerOf('man')).toBe('man');
    expect(seedWearerOf('non_binary')).toBe('non_binary');
  });

  it('tags an icon from the pool, ignoring case and spacing', () => {
    expect(iconTag(' hailey  bieber ')).toBe('Clean-girl minimal');
    expect(iconTag('Someone Else')).toBe('');
  });

  it('seeds the pool with her types’ houses for who she is, first pick first', () => {
    expect(wallPool('brands', ['Heritage', 'Utility'], 'man').slice(0, 5)).toEqual([
      'Barbour',
      "Drake's",
      'Belstaff',
      'Joules',
      'Stone Island',
    ]);
    expect(wallPool('brands', ['Bohemian'], 'non_binary').slice(0, 4)).toEqual(
      MEN_BRAND_SEED.Bohemian.non_binary,
    );
    // A retired or other-set name reads as its style in her set.
    expect(wallPool('brands', ['Avant-garde']).slice(0, 5)).toEqual(
      wallPool('brands', ['Avant-Garde']).slice(0, 5),
    );
    // With no type picked, her wearer's houses lead, style by style.
    expect(wallPool('brands', [], 'man').slice(0, 4)).toEqual(MEN_BRAND_SEED.Minimal.man);
    expect(wallPool('brands', [], 'woman').slice(0, 3)).toEqual([
      'M&S Autograph',
      'J.Crew',
      'Ralph Lauren',
    ]);
    // Her icons are read through today's eight (Magpie as Eclectic).
    expect(wallPool('icons', ['Magpie'])[0]).toBe('Iris Apfel');
    expect(wallPool('icons', [], 'man')[0]).toBe('Carolyn Bessette-Kennedy');
    const all = wallPool('brands', ['Minimalist'], 'woman').map(normName);
    expect(new Set(all).size).toBe(all.length);
  });

  it('opens the onboarding wall on the design’s eighteen, then her styles’ houses', () => {
    expect(onboardingBrands([], 'man')).toEqual([...ONBOARDING_BRAND_BASELINE]);
    expect(ONBOARDING_BRAND_BASELINE).toHaveLength(18);
    const pool = new Set(BRAND_POOL.map(normName));
    for (const b of ONBOARDING_BRAND_BASELINE) expect(pool.has(normName(b))).toBe(true);
    // A man's Utility then Heritage, baseline houses not repeated.
    const wall = onboardingBrands(['Utility', 'Heritage'], 'man');
    expect(wall.slice(18, 21)).toEqual(['Stone Island', 'Carhartt WIP', 'A-Cold-Wall*']);
    expect(wall).toContain('Barbour');
    expect(new Set(wall.map(normName)).size).toBe(wall.length);
    // A woman's Minimalist adds Uniqlo U and Studio Nicholson; the rest are already there.
    expect(onboardingBrands(['Minimalist'], 'woman').slice(18)).toEqual([
      'Uniqlo U',
      'Studio Nicholson',
    ]);
  });

  it('ranks unkept names by her types and what she kept, ties in pool order', () => {
    const ranked = wallRanked('brands', [], ['Stone Island'], 'man');
    expect(ranked).not.toContain('Stone Island');
    // Stone Island seeds the man's Utility: its houses lead, in pool order.
    expect(ranked.slice(0, 2)).toEqual(['Carhartt WIP', 'A-Cold-Wall*']);
    expect(wallRanked('brands', [], [])).toEqual(wallPool('brands', []));
  });

  it('labels the investment level and age band the prompt reads', () => {
    expect(investmentLabel('500_1500')).toBe('€500–1,500');
    expect(investmentLabel(null)).toBe('');
    expect(ageBandLabel('45_54')).toBe('45–54');
  });

  it('offers the read season and its two neighbours, then the rest', () => {
    expect(seasonChoices('Soft Autumn', false)).toEqual([
      'Soft Autumn',
      'True Autumn',
      'Soft Summer',
    ]);
    expect(seasonChoices('Light Summer', false)[2]).toBe('Light Spring');
    const all = seasonChoices('Soft Autumn', true);
    expect(all).toHaveLength(12);
    expect(new Set(all).size).toBe(12);
    expect(seasonChoices(null, false)).toHaveLength(12);
  });

  it('renders a chosen season from the catalog, keeping the photograph’s values', () => {
    const read = buildColorHarmony({
      season: 'Soft Autumn',
      undertone: 'Warm',
      contrast: 'Low',
      skin_tone_hex: '#C69C7D',
    }).dna;
    const { render, dna } = chooseSeason('True Autumn', read);
    expect(render.season).toBe('True Autumn');
    expect(dna.archetype_name).toBe('True Autumn');
    expect(dna.verified_undertone).toBe('Warm');
    expect(dna.extracted_values.skin_tone_hex).toBe('#C69C7D');
    expect(dna.classification.source).toBe('chosen');
    expect(dna.classification.primitive_season).toBe(read.classification.primitive_season);
  });

  it('remembers what the photograph read through every hand pick', () => {
    const read = buildColorHarmony({ season: 'Light Spring', undertone: 'Warm' }).dna;
    const first = chooseSeason('True Winter', read);
    expect(first.render.read_season).toBe('Light Spring');
    const second = chooseSeason('Dark Winter', first.dna);
    expect(second.render.read_season).toBe('Light Spring');
    expect(second.dna.classification.read_season).toBe('Light Spring');
    // The list stays anchored on the reading, whatever she picked last.
    expect(seasonChoices(second.render.read_season ?? null, false)[0]).toBe('Light Spring');
  });
});

describe('her style types in the prompt', () => {
  it('adds each of her picks as a lean, below her brief', () => {
    const block = styleDnaPromptBlock({
      style_archetypes: ['Magpie'],
      presence: 'woman',
      brief: { loves: ['A defined waist'] },
    });
    expect(block).toContain('STYLE TYPE — her own placing: Magpie.');
    expect(block).toContain(
      '- Magpie: reaches for vintage and Vinted finds, clashing prints, the odd unusual piece; palette jewel tones, anything goes;',
    );
    expect(block).toMatch(/step outside them when the look is better for it/);
    expect(block.indexOf('HER STYLE BRIEF')).toBeLessThan(block.indexOf('HER STYLES, AS A LEAN'));
  });

  it('reads her stored names in her set, and gives him no lean', () => {
    const her = styleDnaPromptBlock({ style_archetypes: ['Eclectic', 'Bohemian'] });
    expect(her).toContain('her own placing: Magpie, Romantic.');
    const him = styleDnaPromptBlock({ style_archetypes: ['Magpie'], presence: 'man' });
    expect(him).toContain('her own placing: Eclectic.');
    expect(him).not.toContain('AS A LEAN');
  });

  it('never names a designer house', () => {
    const block = styleDnaPromptBlock({ style_archetypes: [...WOMEN_STYLE_TYPES].slice(0, 8) });
    const lean = block.slice(block.indexOf('HER STYLES, AS A LEAN'));
    for (const house of BRAND_POOL.filter((b) => b !== 'Vinted'))
      expect(lean.toLowerCase(), house).not.toContain(house.toLowerCase());
  });
});

describe('her brief in the prompt', () => {
  it('carries every kept line, never capped at eight (legacy 2026-10-13)', () => {
    const rules = Array.from({ length: 11 }, (_, i) => `Rule ${i + 1}`);
    expect(briefList(rules)).toHaveLength(11);
    const block = styleDnaPromptBlock({ brief: { rules } });
    expect(block).toContain('Rule 11');
    // Her brief leads, after the one line saying fenced text is data (SEC-23).
    expect(block.split('\n')[1]).toMatch(/^HER STYLE BRIEF/);
  });
});
