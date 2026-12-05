// The digital twin's vocabulary (legacy settings.html 2026-10-07/08): style types, the brand and icon
// walls, the investment level, the facts and the season wheel. Names and labels reach prompts, so
// they live here; the explanatory lines beside them are copy.
import { buildColorHarmony } from './compose';
import type { SeasonName } from './types';

// Two sets of eight style types, chosen by who she is (style archetypes v2, 3 Dec). Women (and
// Prefer not to say) get Liberty's eight; men and non-binary keep the eight of 30 Oct. Each is in
// the order onboarding shows it, and a stored value is its display name, exact.
export const WOMEN_STYLE_TYPES = [
  'Classic',
  'Minimalist',
  'Magpie',
  'Romantic',
  'Off Duty',
  'Avant-Garde',
  'Modern',
  'Tomboy',
] as const;
export const MEN_STYLE_TYPES = [
  'Minimal',
  'Modern',
  'Classic',
  'Sculptural',
  'Bohemian',
  'Eclectic',
  'Heritage',
  'Utility',
] as const;
export type WomenStyleType = (typeof WOMEN_STYLE_TYPES)[number];
export type MenStyleType = (typeof MEN_STYLE_TYPES)[number];
export type StyleType = WomenStyleType | MenStyleType;

// Every name either set holds, plus the spellings retired on 30 Oct: what a request may carry.
export const STYLE_TYPE_NAMES: readonly string[] = [
  ...new Set<string>([...WOMEN_STYLE_TYPES, ...MEN_STYLE_TYPES, 'Off-duty', 'Avant-garde']),
];

// A name from the other set, or a retired spelling, read as its nearest style in hers. The two
// maps are inverse on the sixteen current names, so a value read through one and written back
// through the other lands where it began (an older phone build round-trips her picks).
export const TO_WOMEN_STYLE: Readonly<Record<string, WomenStyleType>> = {
  Minimal: 'Minimalist',
  Sculptural: 'Avant-Garde',
  Bohemian: 'Romantic',
  Eclectic: 'Magpie',
  Heritage: 'Tomboy',
  Utility: 'Off Duty',
  'Off-duty': 'Off Duty',
  'Avant-garde': 'Avant-Garde',
};
export const TO_MEN_STYLE: Readonly<Record<string, MenStyleType>> = {
  Minimalist: 'Minimal',
  'Avant-Garde': 'Sculptural',
  Magpie: 'Eclectic',
  Tomboy: 'Heritage',
  'Off Duty': 'Utility',
  Romantic: 'Bohemian',
  'Off-duty': 'Modern',
  'Avant-garde': 'Sculptural',
};

// What each of her styles means to the prompt (Liberty's draft, 3 Dec): pieces she reaches for,
// its palette, and how Robes styles it. Read as a lean, never a rule. No designer names here: a
// look's words could repeat them.
export const STYLE_TYPE_DETAILS: Record<
  WomenStyleType,
  { pieces: string; palette: string; styling: string }
> = {
  Classic: {
    pieces: 'blazer, crisp shirt, straight-leg jeans, trench, loafers',
    palette: 'navy, camel, white, black',
    styling: 'starts from structure, then adds one current piece so it never goes safe',
  },
  Minimalist: {
    pieces: 'fine knits, wide trousers, slip skirt, plain leather',
    palette: 'stone, oat, grey, black',
    styling: 'tonal and quiet: texture does the work colour would. No logos, few accessories',
  },
  Magpie: {
    pieces: 'vintage and Vinted finds, clashing prints, the odd unusual piece',
    palette: 'jewel tones, anything goes',
    styling: 'mixes eras and price points, and brings back the find she forgot she had',
  },
  Romantic: {
    pieces: 'midi skirts, blouses, florals, ballet flats, cardigans',
    palette: 'blush, cream, sage, butter',
    styling: 'pairs the soft piece with something structured so it feels grown-up',
  },
  'Off Duty': {
    pieces: 'straight jeans, sweatshirt, oversized shirt, trainers, field jacket',
    palette: 'denim, grey marl, white, navy',
    styling: 'relaxed pieces plus one sharp one, so it reads as a choice',
  },
  'Avant-Garde': {
    pieces:
      'asymmetric shirts, cocoon coats, skirts over trousers, sculptural dresses, platform shoes',
    palette: 'black, charcoal, white, ink',
    styling: 'leads with silhouette and proportion, and keeps colour out so the shape reads',
  },
  Modern: {
    pieces:
      'fine-knit polos, wide trousers, one tactile jacket, the good bag, sculptural jewellery, a silk scarf',
    palette: 'chocolate, cream, olive, with a hit of red or cobalt',
    styling: 'a minimal base where texture, one colour and the accessories carry the look',
  },
  Tomboy: {
    pieces:
      'oversized suiting, poplin shirts, rugby shirts, chinos, brogues, loafers, a steel watch',
    palette: 'navy, grey, khaki, white, brown',
    styling: 'takes the cut and details from menswear and keeps the proportions relaxed',
  },
};

// How many she may hold: three for her, every one of today's eight for him (v2 decision).
export const WOMEN_STYLE_MAX = 3;

// Whose houses the walls lead with. 'unspecified' (Prefer not to say) is styled as a woman.
export const SEED_WEARERS = ['woman', 'man', 'non_binary'] as const;
export type SeedWearer = (typeof SEED_WEARERS)[number];
export const seedWearerOf = (presence: string | null | undefined): SeedWearer =>
  presence === 'man' || presence === 'non_binary' ? presence : 'woman';

export const styleTypesFor = (presence: string | null | undefined): readonly StyleType[] =>
  seedWearerOf(presence) === 'woman' ? WOMEN_STYLE_TYPES : MEN_STYLE_TYPES;
export const styleTypeMax = (presence: string | null | undefined): number =>
  seedWearerOf(presence) === 'woman' ? WOMEN_STYLE_MAX : MEN_STYLE_TYPES.length;

export function styleTypeOf(name: string, presence?: string | null): StyleType | null {
  const woman = seedWearerOf(presence) === 'woman';
  const set: readonly string[] = woman ? WOMEN_STYLE_TYPES : MEN_STYLE_TYPES;
  if (set.includes(name)) return name as StyleType;
  const map = woman ? TO_WOMEN_STYLE : TO_MEN_STYLE;
  return Object.hasOwn(map, name) ? (map[name] ?? null) : null;
}

// Her types in her set: other names mapped, unknown dropped, a repeat kept at its first place.
// Not capped: the cap is the write's (styleTypeMax), so a read never hides a stored pick.
export function styleTypesOf(names: readonly string[], presence?: string | null): StyleType[] {
  const out: StyleType[] = [];
  for (const n of names) {
    const t = styleTypeOf(n, presence);
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

// The names the app carried, the prototype's fifty, Liberty's list and the archetype houses
// (30 Oct), deduped by name.
export const BRAND_POOL: readonly string[] = [
  'The Row',
  'Totême',
  'Khaite',
  'Loewe',
  'Celine',
  'Prada',
  'Miu Miu',
  'Bottega Veneta',
  'Jil Sander',
  'Lemaire',
  'Max Mara',
  'Chloé',
  'Dôen',
  'Sézane',
  'Ganni',
  'Acne Studios',
  'Jacquemus',
  'Alaïa',
  'Maison Margiela',
  'Dries Van Noten',
  'Marni',
  'Simone Rocha',
  'Isabel Marant',
  'Saint Laurent',
  'Valentino',
  'Gucci',
  'Hermès',
  'Chanel',
  'Dior',
  'Fendi',
  'Victoria Beckham',
  'Gabriela Hearst',
  'Proenza Schouler',
  'Staud',
  'Reformation',
  'COS',
  'Arket',
  'Me+Em',
  'Joseph',
  'Vince',
  'Agolde',
  'Ulla Johnson',
  'Zimmermann',
  'Nili Lotan',
  'Loro Piana',
  'Brunello Cucinelli',
  'Comme des Garçons',
  'Yohji Yamamoto',
  'Paloma Wool',
  'Courrèges',
  'Cou Cou',
  'The Frankie Shop',
  'Phoebe Philo',
  'Auralee',
  'Rick Owens',
  'Carolina Herrera',
  'Adidas',
  'Nike',
  'H&M',
  'Zara',
  'Uniqlo',
  'Louis Vuitton',
  'Ralph Lauren',
  'CAMILLA AND MARC',
  'Carven',
  'Chopova Lowena',
  'Julie Kegels',
  'Kallmeyer',
  'LABRUM London',
  'Matières Fécales',
  'Marks & Spencer',
  '& Other Stories',
  'Mango',
  'Dunnes Stores',
  'Penneys',
  'Studio Nicholson',
  'Our Legacy',
  'Aimé Leon Dore',
  'Universal Works',
  'M&S Autograph',
  'Zegna',
  'Reiss',
  'SuitSupply',
  'Tom Ford',
  'J.Crew',
  'Margaret Howell',
  'Wales Bonner',
  'Story mfg.',
  'Bode',
  'Collina Strada',
  'Sandy Liang',
  'Craig Green',
  'Supreme',
  'Stüssy',
  'Charles Jeffrey Loverboy',
  'Telfar',
  'Vivienne Westwood',
  'Dr. Martens',
  'Joules',
  'Barbour',
  "Drake's",
  'Belstaff',
  'Carhartt WIP',
  'Stone Island',
  'A-Cold-Wall*',
  'Orslow',
  'Dickies',
  'Filson',
  'Patagonia',
  'The North Face',
  "Levi's",
  'Uniqlo U',
  'Nanushka',
  'Vinted',
  'Lululemon',
  'Alo',
  'Weekday',
];

// Her houses by type (v2 brand seeds, approved 3 Dec): high street, mid, high end. The wall
// interleaves the tiers (one of each, then again) so all three show above the fold.
export const WOMEN_BRAND_TIERS: Record<
  WomenStyleType,
  readonly [highStreet: readonly string[], mid: readonly string[], highEnd: readonly string[]]
> = {
  Classic: [
    ['M&S Autograph', 'Zara'],
    ['J.Crew', 'Me+Em'],
    ['Ralph Lauren', 'Max Mara'],
  ],
  Minimalist: [
    ['COS', 'Uniqlo U'],
    ['Arket', 'Studio Nicholson'],
    ['Totême', 'The Row'],
  ],
  Magpie: [
    ['Vinted', 'Mango'],
    ['Ganni', 'Sézane'],
    ['Marni', 'Dries Van Noten'],
  ],
  Romantic: [
    ['& Other Stories', 'Zara'],
    ['Reformation', 'Sézane'],
    ['Dôen', 'Simone Rocha'],
  ],
  'Off Duty': [
    ['Uniqlo', 'H&M'],
    ["Levi's", 'Agolde', 'Lululemon', 'Alo'],
    ['Acne Studios', 'Isabel Marant'],
  ],
  'Avant-Garde': [
    ['COS', 'Weekday'],
    ['Nanushka', 'The Frankie Shop'],
    ['Comme des Garçons', 'Rick Owens'],
  ],
  Modern: [
    ['Zara', 'Mango'],
    ['Me+Em', 'Nanushka'],
    ['Lemaire', 'Celine'],
  ],
  Tomboy: [
    ['Uniqlo U', 'COS'],
    ['Studio Nicholson', 'Our Legacy'],
    ['Margaret Howell', 'Ralph Lauren'],
  ],
};

const interleave = (tiers: readonly (readonly string[])[]): string[] => {
  const out: string[] = [];
  for (let i = 0; i < Math.max(...tiers.map((t) => t.length)); i++)
    for (const t of tiers) if (t[i] !== undefined) out.push(t[i] as string);
  return out;
};

// A type's houses for who she is; a name from the other set is read as its nearest type first.
export function brandSeed(type: string, presence?: string | null): readonly string[] {
  const wearer = seedWearerOf(presence);
  const t = styleTypeOf(type, presence);
  if (!t) return [];
  if (wearer === 'woman') return interleave(WOMEN_BRAND_TIERS[t as WomenStyleType]);
  return MEN_BRAND_SEED[t as MenStyleType][wearer];
}

// Men's and non-binary houses by type (Annie's table, 30 Oct), unchanged by v2.
export const MEN_BRAND_SEED: Record<
  MenStyleType,
  Record<'man' | 'non_binary', readonly string[]>
> = {
  Minimal: {
    man: ['COS', 'Lemaire', 'The Row', 'Jil Sander'],
    non_binary: ['COS', 'Lemaire', 'Studio Nicholson', 'Jil Sander'],
  },
  Modern: {
    man: ['Auralee', 'Our Legacy', 'Celine', 'Rick Owens', 'Aimé Leon Dore', 'Universal Works'],
    non_binary: ['Celine', 'Auralee', 'Our Legacy', 'The Row'],
  },
  Classic: {
    man: [
      'Ralph Lauren',
      'Brunello Cucinelli',
      'Zegna',
      'Reiss',
      'SuitSupply',
      'Tom Ford',
      'J.Crew',
    ],
    non_binary: ['Margaret Howell', 'COS', 'Auralee'],
  },
  Sculptural: {
    man: ['Lemaire', 'Rick Owens', 'Celine'],
    non_binary: ['Celine', 'Lemaire', 'The Row', 'Jil Sander', 'Dries Van Noten'],
  },
  Bohemian: {
    man: ['Wales Bonner', 'Story mfg.', 'Bode'],
    non_binary: ['Marni', 'Dries Van Noten', 'Collina Strada', 'Sandy Liang'],
  },
  Eclectic: {
    man: [
      'Comme des Garçons',
      'Craig Green',
      'Dries Van Noten',
      'Marni',
      'Gucci',
      'Supreme',
      'Stüssy',
    ],
    non_binary: [
      'Comme des Garçons',
      'Rick Owens',
      'Charles Jeffrey Loverboy',
      'Telfar',
      'Vivienne Westwood',
      'Dr. Martens',
    ],
  },
  Heritage: {
    man: ['Barbour', "Drake's", 'Belstaff', 'Joules'],
    non_binary: ['Universal Works', 'Carhartt WIP', 'Margaret Howell'],
  },
  Utility: {
    man: [
      'Stone Island',
      'Carhartt WIP',
      'A-Cold-Wall*',
      'Orslow',
      'Dickies',
      'Filson',
      'Patagonia',
      'The North Face',
      "Levi's",
    ],
    non_binary: ['Carhartt WIP', 'Universal Works', 'Uniqlo U', 'Dickies', "Levi's"],
  },
};

// Each icon carries the one tag Robes reads as a register.
export const ICON_POOL: readonly (readonly [name: string, tag: string])[] = [
  ['Carolyn Bessette-Kennedy', 'Nineties minimal'],
  ['Jane Birkin', 'French undone'],
  ['Hailey Bieber', 'Clean-girl minimal'],
  ['Zoë Kravitz', 'Rock-and-roll ease'],
  ['Sienna Miller', 'Boho polish'],
  ['Sophia Loren', 'Italian glamour'],
  ['Phoebe Philo', 'Intellectual minimal'],
  ['Audrey Hepburn', 'Gamine classic'],
  ['Lauren Hutton', 'American ease'],
  ['Caroline de Maigret', 'Parisian cool'],
  ['Charlotte Gainsbourg', 'Undone tailoring'],
  ['Grace Kelly', 'Polished classic'],
  ['Lee Radziwill', 'Society precision'],
  ['Olivia Dean', 'Soft modern'],
  ['Gwyneth Paltrow', 'Mature minimal'],
  ['Kendall Jenner', 'Designer, fashion-forward'],
  ['Sofia Coppola', 'Quiet preppy'],
  ['Tilda Swinton', 'Avant-garde'],
  ['Iris Apfel', 'Maximal eclectic'],
  ['Diane Keaton', 'Tailored heritage'],
  ['Margot Robbie', 'Modern utility'],
];

// Icons by today's eight types; her types are read through TO_MEN_STYLE (icons are off for the
// MVP, so v2 adds no icon seeds of its own).
export const ICON_SEED: Record<MenStyleType, readonly string[]> = {
  Minimal: ['Carolyn Bessette-Kennedy', 'Phoebe Philo', 'Gwyneth Paltrow'],
  Modern: ['Olivia Dean', 'Kendall Jenner', 'Hailey Bieber'],
  Classic: ['Grace Kelly', 'Carolyn Bessette-Kennedy', 'Lee Radziwill', 'Audrey Hepburn'],
  Sculptural: ['Tilda Swinton', 'Phoebe Philo'],
  Bohemian: ['Jane Birkin', 'Sienna Miller'],
  Eclectic: ['Iris Apfel', 'Zoë Kravitz'],
  Heritage: ['Diane Keaton', 'Lauren Hutton', 'Sofia Coppola'],
  Utility: ['Margot Robbie', 'Lauren Hutton'],
};

export const normName = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, ' ');
const sameName = (a: string, b: string): boolean => normName(a) === normName(b);

export function iconTag(name: string): string {
  return ICON_POOL.find(([n]) => sameName(n, name))?.[1] ?? '';
}

export type WallKind = 'brands' | 'icons';

const seedFor = (kind: WallKind, type: StyleType, presence?: string | null): readonly string[] => {
  if (kind === 'brands') return brandSeed(type, presence);
  const t = styleTypeOf(type, 'man');
  return t ? ICON_SEED[t as MenStyleType] : [];
};

// Her types' houses first, then every house seeded for who she is, then the whole wall; deduped by
// name. Retired type names read as their archetype.
export function wallPool(
  kind: WallKind,
  types: readonly string[],
  presence?: string | null,
): string[] {
  const out: string[] = [];
  const push = (n: string) => {
    if (n && !out.some((x) => sameName(x, n))) out.push(n);
  };
  for (const t of styleTypesOf(types, presence))
    for (const n of seedFor(kind, t, presence)) push(n);
  for (const t of styleTypesFor(presence)) for (const n of seedFor(kind, t, presence)) push(n);
  for (const n of kind === 'brands' ? BRAND_POOL : ICON_POOL.map(([n]) => n)) push(n);
  return out;
}

function seedTypes(kind: WallKind, name: string, presence?: string | null): StyleType[] {
  return styleTypesFor(presence).filter((t) =>
    seedFor(kind, t, presence).some((x) => sameName(x, name)),
  );
}

// The unkept names she would reach for rise first: her types weigh 2, each kept name's types 1;
// ties keep the pool's order. A client rule, never a model call (legacy 2026-10-09).
export function wallRanked(
  kind: WallKind,
  types: readonly string[],
  kept: readonly string[],
  presence?: string | null,
) {
  const pool = wallPool(kind, types, presence).filter((n) => !kept.some((k) => sameName(k, n)));
  const score = new Map<StyleType, number>();
  for (const t of styleTypesOf(types, presence)) score.set(t, (score.get(t) ?? 0) + 2);
  for (const n of kept)
    for (const t of seedTypes(kind, n, presence)) score.set(t, (score.get(t) ?? 0) + 1);
  if (score.size === 0) return pool;
  return pool
    .map((n, i) => ({
      n,
      i,
      s: seedTypes(kind, n, presence).reduce((a, t) => a + (score.get(t) ?? 0), 0),
    }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.n);
}

// The onboarding wall (redline audit, 30 Oct): the design's eighteen houses first, then the
// houses of the styles she picked, for who she is, in her tap order.
export const ONBOARDING_BRAND_BASELINE: readonly string[] = [
  'Totême',
  'COS',
  'Arket',
  'Ganni',
  'Zara',
  'Khaite',
  'The Row',
  'Reformation',
  'Jacquemus',
  'Prada',
  'Miu Miu',
  'Sézane',
  'Celine',
  'Loewe',
  'Uniqlo',
  'Max Mara',
  'Nanushka',
  'Vince',
];
export function onboardingBrands(types: readonly string[], presence?: string | null): string[] {
  const out = [...ONBOARDING_BRAND_BASELINE];
  for (const t of styleTypesOf(types, presence))
    for (const n of brandSeed(t, presence)) if (!out.some((x) => sameName(x, n))) out.push(n);
  return out;
}

// One mandatory answer by yearly spend; the label is what the prompt reads.
export const INVESTMENT_LEVELS = [
  { key: 'under_500', label: 'Under €500' },
  { key: '500_1500', label: '€500–1,500' },
  { key: '1500_5000', label: '€1,500–5,000' },
  { key: '5000_plus', label: '€5,000+' },
] as const;
export type InvestmentLevel = (typeof INVESTMENT_LEVELS)[number]['key'];
export const INVESTMENT_KEYS = INVESTMENT_LEVELS.map((l) => l.key) as [
  InvestmentLevel,
  ...InvestmentLevel[],
];
export const investmentLabel = (key: string | null | undefined): string =>
  INVESTMENT_LEVELS.find((l) => l.key === key)?.label ?? '';

// The facts: size, never weight. Ranges per the prototype.
export const AGE_BANDS = [
  { key: 'under_25', label: 'Under 25' },
  { key: '25_34', label: '25–34' },
  { key: '35_44', label: '35–44' },
  { key: '45_54', label: '45–54' },
  { key: '55_64', label: '55–64' },
  { key: '65_plus', label: '65+' },
] as const;
export type AgeBand = (typeof AGE_BANDS)[number]['key'];
export const AGE_BAND_KEYS = AGE_BANDS.map((a) => a.key) as [AgeBand, ...AgeBand[]];
export const ageBandLabel = (key: string | null | undefined): string =>
  AGE_BANDS.find((a) => a.key === key)?.label ?? '';
// Musts and hard nos as chips: a tap files the line with the chip as its prompt. Head covered is a
// must (a rule Robes keeps on every look), never a no.
export const MUST_CHIPS = {
  rules: ['Head covered', 'Covered arms', 'Covered legs'],
  avoids: ['Heels', 'Polo necks', 'Metals', 'Sheer', 'Prints'],
} as const;

// The twelve seasons round the wheel; a misread usually lands next door.
export const SEASON_WHEEL: readonly SeasonName[] = [
  'Light Spring',
  'Warm Spring',
  'Clear Spring',
  'Clear Winter',
  'True Winter',
  'Dark Winter',
  'Dark Autumn',
  'True Autumn',
  'Soft Autumn',
  'Soft Summer',
  'True Summer',
  'Light Summer',
];

// The read season, its two neighbours, then (on "Another season") the rest. Anchored on what her
// photograph read, never on a season she has since picked, so the list holds still under her.
export function seasonChoices(read: string | null, more: boolean): SeasonName[] {
  const i = SEASON_WHEEL.indexOf(read as SeasonName);
  if (i < 0) return [...SEASON_WHEEL];
  const near = [SEASON_WHEEL[i], SEASON_WHEEL[(i + 11) % 12], SEASON_WHEEL[(i + 1) % 12]].filter(
    (s): s is SeasonName => s !== undefined,
  );
  return more ? [...near, ...SEASON_WHEEL.filter((s) => !near.includes(s))] : near;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {};

// A season she chose by hand: that season's catalog render, no model call; the photograph's
// undertone, contrast and hexes ride along (legacy /api/stylenotes/season).
export function chooseSeason(season: SeasonName, current: unknown) {
  const c = obj(current);
  const ev = obj(c.extracted_values);
  const built = buildColorHarmony({
    season,
    undertone: c.verified_undertone,
    contrast: c.calculated_contrast,
    skin_tone_hex: ev.skin_tone_hex,
    hair_color_hex: ev.hair_color_hex,
    eye_color_hex: ev.eye_color_hex,
    season_reasoning: 'Chosen by hand in Settings.',
  });
  const prior = obj(c.classification);
  const primitive = prior.primitive_season;
  // The photograph's own call survives every hand pick: it anchors the season list.
  const read =
    typeof prior.read_season === 'string'
      ? prior.read_season
      : prior.source !== 'chosen' && typeof c.archetype_name === 'string'
        ? c.archetype_name
        : null;
  const classification = {
    ...built.dna.classification,
    source: 'chosen',
    ...(typeof primitive === 'string'
      ? { primitive_season: primitive, agreement: primitive === season }
      : {}),
    ...(read ? { read_season: read } : {}),
  };
  return {
    render: { ...built.render, ...(read ? { read_season: read } : {}) },
    dna: { ...built.dna, classification },
  };
}

// Onboarding's photographs per style, chosen by who she is: three of Liberty's for each of hers
// (v2), four for his and theirs. Each app bundles the files under these keys (web
// public/archetypes, native assets/archetypes).
export const archetypeImageCount = (presence?: string | null): number =>
  seedWearerOf(presence) === 'woman' ? 3 : 4;
export const archetypeSlug = (type: string): string => type.toLowerCase().replace(/[^a-z]+/g, '-');
export function archetypeImageKeys(type: StyleType, presence?: string | null): string[] {
  const folder = seedWearerOf(presence).replace('_', '-');
  return Array.from(
    { length: archetypeImageCount(presence) },
    (_, i) => `${folder}/${archetypeSlug(type)}-${i + 1}`,
  );
}
