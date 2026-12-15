// One of each on a look's rack (tester, 1 Dec 2026: a draft drawn with two of the same Loewe bag
// she does not own). Her pieces were kept once by id, but nothing stopped two proposals naming
// the same piece, two the Shop's finder turned into the same product, or a second bag. Every
// path that makes a rack from Robes' rows (style-piece, Restyle it all, the look prompt, after
// the Shop's finder) runs it, so neither the stored rack nor its picture holds a piece twice.

import { categoryFromWords } from '../taxonomy';
import { nameNoBrand } from './index';

// A look wears one of each of these (style-piece's ONE PIECE PER SLOT, v3's normaliser): one pair
// of shoes, one bag, one bottom, one dress. Tops and outer layers may stack, so they are not here.
export const SINGLE_SLOTS = ['Shoes', 'Bags', 'Bottoms', 'Dresses'] as const;
export type SingleSlot = (typeof SINGLE_SLOTS)[number];

// What the rule reads of a row, whatever shape the row has.
export interface RackItem {
  // Her piece, or null for a proposal.
  pieceId: string | null;
  name: string;
  // Her piece's stored category; for a proposal, the category Robes gave it.
  category: string | null | undefined;
  brand?: string | null;
  // The shop's page for a proposal the Shop's finder matched.
  url?: string | null;
  wishlistItemId?: string | null;
  // What the look is built around: the wish a draft was started from, which holds its slot as her
  // own piece does, or her own piece (Style this piece), which beats her other pieces for it.
  anchor?: boolean;
}

const isSlot = (c: string): c is SingleSlot => (SINGLE_SLOTS as readonly string[]).includes(c);

// A dress is worn instead of a bottom, never with one (Abby, 12 Dec 2026: a draft drew her dress
// with her skirt and a vest). The two slots are one place on her: a look holds a dress or a bottom.
const INSTEAD: Partial<Record<SingleSlot, SingleSlot>> = { Dresses: 'Bottoms', Bottoms: 'Dresses' };

// The slot a row fills, if it is one a look wears once. The stored category decides; only a row
// filed as Accessories or Other is read from its name ("Loewe Puzzle bag" is a bag).
export function slotOf(item: Pick<RackItem, 'name' | 'category'>): SingleSlot | null {
  const said = categoryFromWords(item.category ?? '', item.name);
  if (isSlot(said)) return said;
  if (said !== 'Accessories' && said !== 'Other') return null;
  const named = categoryFromWords('', item.name);
  return isSlot(named) ? named : null;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// The piece a row names, brand aside, with the category it reads as.
function nameKey(item: RackItem): string {
  const name = words(nameNoBrand(item.name, item.brand));
  const kind = slotOf(item) ?? categoryFromWords(item.category ?? '', item.name);
  return name ? `${kind}|${name}` : '';
}

// The shop's page, without its fragment or a trailing slash.
function urlKey(url: string | null | undefined): string {
  const raw = (url ?? '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return `${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`;
  } catch {
    return raw;
  }
}

// The same piece twice: her piece by id; else the same name in the same category, the same shop
// page, or the same wish.
export function sameItem(a: RackItem, b: RackItem): boolean {
  if (a.pieceId && b.pieceId) return a.pieceId === b.pieceId;
  const na = nameKey(a);
  if (na && na === nameKey(b)) return true;
  const ua = urlKey(a.url);
  if (ua && ua === urlKey(b.url)) return true;
  return Boolean(a.wishlistItemId && a.wishlistItemId === b.wishlistItemId);
}

// The rack with each piece once and one row per single slot, in its own order. Her pieces are
// never dropped for a slot (only a second copy of one of hers by id), except that a dress and a
// bottom are never kept together: the piece the look is built around wins, else the dress. A
// proposal goes when it repeats a row kept before it, or its slot (or the dress-or-bottom place)
// is already worn. Her pieces are kept first, then the anchor wish, then the rest in the order
// given.
export function oneOfEach<T>(rows: readonly T[], view: (row: T) => RackItem): T[] {
  const items = rows.map((row, i) => ({ i, item: view(row) }));
  // The piece the look is built around first, then her pieces, then the anchor wish, then the
  // rest; between two of hers, a dress before a bottom, so the dress is the one worn.
  const rank = (x: RackItem) => (x.pieceId ? (x.anchor ? -1 : 0) : x.anchor ? 1 : 2);
  const dressFirst = (x: RackItem) => (slotOf(x) === 'Dresses' ? 0 : 1);
  const order = [...items].sort(
    (a, b) => rank(a.item) - rank(b.item) || dressFirst(a.item) - dressFirst(b.item) || a.i - b.i,
  );
  const kept: RackItem[] = [];
  const keep = new Set<number>();
  const worn = new Set<SingleSlot>();
  for (const { i, item } of order) {
    if (kept.some((k) => sameItem(k, item))) continue;
    const slot = slotOf(item);
    if (!item.pieceId && slot && worn.has(slot)) continue;
    // A dress and a bottom are never worn together, hers or not.
    const instead = slot ? INSTEAD[slot] : undefined;
    if (instead && worn.has(instead)) continue;
    if (slot) worn.add(slot);
    kept.push(item);
    keep.add(i);
  }
  return rows.filter((_, i) => keep.has(i));
}
