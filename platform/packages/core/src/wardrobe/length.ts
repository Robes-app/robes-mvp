import { sheetL1For } from '../taxonomy';

// A piece's length is hers to set (plan 2026-12-08-piece-length, Jenny 7 Dec 2026): a hanger photo
// cannot say where a hem falls on her, and Robes' guess drew an ankle-length skirt mid-calf. She
// picks from her piece's own family of lengths, on its page or by correcting a look; the drawing
// takes it as true. Labels live in @robes/copy (`wardrobe.length`); the drawing's words live here.

export const LENGTH_IDS = [
  'cropped',
  'waist',
  'hip',
  'longline',
  'thigh',
  'knee',
  'midi',
  'ankle',
  'floor',
  'mini',
  'full',
  'short',
  'capri',
] as const;
export type PieceLength = (typeof LENGTH_IDS)[number];

export type LengthFamily = 'upper' | 'coat' | 'skirt' | 'leg' | 'shorts';

export const LENGTH_FAMILIES: Record<LengthFamily, readonly PieceLength[]> = {
  upper: ['cropped', 'waist', 'hip', 'longline'],
  coat: ['hip', 'thigh', 'knee', 'midi', 'ankle'],
  skirt: ['mini', 'knee', 'midi', 'ankle', 'floor'],
  leg: ['cropped', 'ankle', 'full'],
  // Annie, 8 Dec 2026.
  shorts: ['short', 'knee', 'capri'],
};

export interface LengthPiece {
  label?: string | null;
  category?: string | null;
  categoryL2?: string | null;
  categoryL3?: string | null;
}

const BY_L2: Record<string, LengthFamily> = {
  'T-shirts & tees': 'upper',
  'Shirts & blouses': 'upper',
  'Camisoles & sleeveless': 'upper',
  Bodysuits: 'upper',
  'Statement tops': 'upper',
  'Sweatshirts & hoodies': 'upper',
  'Jumpers & sweaters': 'upper',
  Cardigans: 'upper',
  Jackets: 'upper',
  Blazers: 'upper',
  Coats: 'coat',
  Trousers: 'leg',
  Jeans: 'leg',
  'Jumpsuits & playsuits': 'leg',
  Skirts: 'skirt',
  'Day dresses': 'skirt',
  'Occasion & evening': 'skirt',
  Shorts: 'shorts',
};

const BY_L3: Record<string, LengthFamily> = {
  'Knit dress': 'skirt',
  'Cardigan coat / coatigan': 'coat',
};

const COAT = /\b(coats?|trench|parka|mac|duster|overcoat)\b/i;
const SKIRT = /\b(skirts?|dress(es)?|gown)\b/i;
const SHORTS = /\bshorts\b/i;

// The family a piece's lengths come from, or null for a piece with none (shoes, bags, jewellery).
// Its type decides first, then its legacy category read with its name.
export function lengthFamilyOf(p: LengthPiece): LengthFamily | null {
  const l3 = p.categoryL3 ? BY_L3[p.categoryL3] : undefined;
  if (l3) return l3;
  const l2 = p.categoryL2 ? BY_L2[p.categoryL2] : undefined;
  if (l2) return l2;
  if (p.categoryL2 && sheetL1For(p.categoryL2)) return null;
  const name = p.label ?? '';
  switch (p.category) {
    case 'Tops':
      return 'upper';
    case 'Dresses':
      return 'skirt';
    case 'Outerwear':
      return COAT.test(name) ? 'coat' : 'upper';
    case 'Bottoms':
      if (SHORTS.test(name)) return 'shorts';
      return SKIRT.test(name) ? 'skirt' : 'leg';
    default:
      return null;
  }
}

export function lengthChoicesOf(p: LengthPiece): readonly PieceLength[] {
  const family = lengthFamilyOf(p);
  return family ? LENGTH_FAMILIES[family] : [];
}

export function isPieceLength(v: unknown): v is PieceLength {
  return typeof v === 'string' && (LENGTH_IDS as readonly string[]).includes(v);
}

// Her stored answer, read leniently: anything else is none.
export function lengthOf(raw: unknown): PieceLength | null {
  return isPieceLength(raw) ? raw : null;
}

// Where the hem falls, in the drawing's words. "Cropped" is a top above the waist and trousers
// above the ankle, so the family decides.
const DRAWN: Record<LengthFamily, Partial<Record<PieceLength, string>>> = {
  upper: {
    cropped: 'cropped, the hem above the natural waist',
    waist: 'waist-length, the hem at the natural waist',
    hip: 'hip-length, the hem at the hip',
    longline: 'longline, the hem at mid-thigh or below',
  },
  coat: {
    hip: 'hip-length, the hem at the hip',
    thigh: 'thigh-length, the hem at mid-thigh',
    knee: 'knee-length, the hem at the knee',
    midi: 'midi, the hem at mid-calf',
    ankle: 'ankle-length, the hem at the ankle',
  },
  skirt: {
    mini: 'mini, the hem at mid-thigh',
    knee: 'knee-length, the hem at the knee',
    midi: 'midi, the hem at mid-calf',
    ankle: 'ankle-length, the hem at the ankle',
    floor: 'floor-length, the hem brushing the floor',
  },
  leg: {
    cropped: 'cropped, the hem above the ankle',
    ankle: 'ankle-length, the hem at the ankle bone',
    full: 'full length, the hem falling to the shoe',
  },
  shorts: {
    short: 'short, the hem at the upper thigh',
    knee: 'knee-length, the hem at the knee',
    capri: 'capri, the hem at mid-calf',
  },
};

export function drawnLength(p: LengthPiece, length: PieceLength | null): string | null {
  const family = lengthFamilyOf(p);
  return family && length ? (DRAWN[family][length] ?? null) : null;
}

// The words a name may hold for a length, and the one a rename puts in for each answer (none: the
// word is taken out). "Maxi" agrees with an ankle or floor skirt or coat.
const NAME_WORD =
  /\b(cropped|crop|midi|maxi|mini|longline|long-line|capri|(?:knee|ankle|floor|full)[- ]length)\b/i;

const AGREES: Record<PieceLength, readonly string[]> = {
  cropped: ['cropped', 'crop'],
  waist: [],
  hip: [],
  longline: ['longline', 'long-line'],
  thigh: [],
  knee: ['knee-length', 'knee length'],
  midi: ['midi'],
  ankle: ['maxi', 'ankle-length', 'ankle length'],
  floor: ['maxi', 'floor-length', 'floor length'],
  mini: ['mini'],
  full: ['full-length', 'full length'],
  short: [],
  capri: ['capri'],
};

function nameWordFor(family: LengthFamily, length: PieceLength): string | null {
  if (length === 'ankle' || length === 'floor') return family === 'leg' ? 'ankle-length' : 'maxi';
  if (length === 'knee') return 'knee-length';
  // Full length is what trousers are unless said otherwise: the name needs no word for it.
  if (length === 'full') return null;
  return (AGREES[length][0] as string | undefined) ?? null;
}

// The name a length she has set suggests, or null when the name holds no length word or already
// agrees: Robes offers it and never renames by itself. "Navy satin midi skirt" set Ankle reads
// "Navy satin maxi skirt"; "Black cropped velvet jacket" set Hip reads "Black velvet jacket".
export function renameFor(p: LengthPiece, length: PieceLength): string | null {
  const name = p.label ?? '';
  const family = lengthFamilyOf(p);
  const hit = NAME_WORD.exec(name);
  if (!family || !hit) return null;
  const word = hit[0];
  if (AGREES[length].includes(word.toLowerCase())) return null;
  const next = nameWordFor(family, length);
  const swapped = name
    .replace(word, next ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!swapped || swapped === name) return null;
  const first = word === name.slice(0, word.length) && /^[A-Z]/.test(word);
  return first ? swapped.charAt(0).toUpperCase() + swapped.slice(1) : swapped;
}

// The length her piece's name says, within its family, or null: "Black velvet midi pencil skirt"
// is midi, "Cropped jeans" cropped, "Maxi coat" ankle. A word outside the family says nothing
// ("cropped" on a skirt).
const NAMED: Record<string, PieceLength> = {
  cropped: 'cropped',
  crop: 'cropped',
  midi: 'midi',
  maxi: 'ankle',
  mini: 'mini',
  longline: 'longline',
  'long-line': 'longline',
  capri: 'capri',
  'knee-length': 'knee',
  'knee length': 'knee',
  'ankle-length': 'ankle',
  'ankle length': 'ankle',
  'floor-length': 'floor',
  'floor length': 'floor',
  'full-length': 'full',
  'full length': 'full',
};

export function nameLength(p: LengthPiece): PieceLength | null {
  const family = lengthFamilyOf(p);
  const word = NAME_WORD.exec(p.label ?? '')?.[0]?.toLowerCase();
  const length = word ? NAMED[word] : undefined;
  return family && length && LENGTH_FAMILIES[family].includes(length) ? length : null;
}

// From when a name's length can be trusted (wardrobe-analyse v7 reached production's workers at
// 21:22 UTC on 9 Dec 2026): since then a read names a length only when her photo shows the piece
// worn. Before it, Robes guessed lengths from hanger photos (Jenny's 7 Dec scan named eight skirts
// "midi", among them an ankle-length satin skirt), so an older name's word is a guess she confirms.
export const NAME_LENGTH_TRUSTED_FROM = '2026-12-09T21:22:00Z';

export interface DatedLengthPiece extends LengthPiece {
  createdAt?: Date | string | null;
}

function nameTrusted(p: DatedLengthPiece): boolean {
  if (!p.createdAt) return false;
  const at = new Date(p.createdAt).getTime();
  return Number.isFinite(at) && at >= Date.parse(NAME_LENGTH_TRUSTED_FROM);
}

// The length every drawing of the piece holds to (Annie, 10 Dec 2026, after Jenny's midi skirt
// was drawn shorter each time she added a piece): hers when she has set one, else the one its name
// says when the name can be trusted, so a rename changes it. Otherwise its photograph decides.
export function pieceLength(p: DatedLengthPiece, hers: unknown): PieceLength | null {
  return lengthOf(hers) ?? (nameTrusted(p) ? nameLength(p) : null);
}

// The length to ask her to confirm on the piece's page ("Is this midi?"): an older name's guess,
// until she sets a length of her own.
export function lengthToConfirm(p: DatedLengthPiece & { length?: unknown }): PieceLength | null {
  if (lengthOf(p.length) || nameTrusted(p)) return null;
  return nameLength(p);
}
