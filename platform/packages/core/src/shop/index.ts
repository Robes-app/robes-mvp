import type { InvestmentLevel } from '../style-dna/twin';

// The Shop's rules (look prompt PRD H): where she shops, what her investment level allows a piece
// to cost, and whose pieces lead. Pure, so the route and its tests share one answer.

export const SHOP_CATEGORIES = [
  'Tops',
  'Bottoms',
  'Dresses',
  'Outerwear',
  'Shoes',
  'Bags',
  'Accessories',
  'Swimwear',
  'Other',
] as const;
export type ShopCategory = (typeof SHOP_CATEGORIES)[number];

export const SHOP_CURRENCIES = ['EUR', 'GBP', 'AUD', 'USD', 'CAD'] as const;
export type ShopCurrency = (typeof SHOP_CURRENCIES)[number];

// The catalogue's country codes we ask for. `EU` is its pan-European storefront.
export type ShopCountry =
  | 'IE'
  | 'GB'
  | 'AU'
  | 'US'
  | 'CA'
  | 'EU'
  | 'FR'
  | 'DE'
  | 'ES'
  | 'IT'
  | 'NL';
export interface ShopMarket {
  country: ShopCountry;
  currency: ShopCurrency;
}

const COUNTRY_OF: Record<Exclude<ShopCurrency, 'EUR'>, ShopCountry> = {
  GBP: 'GB',
  AUD: 'AU',
  USD: 'US',
  CAD: 'CA',
};
// A euro has no one country: her timezone names it where we know the shops, else all of Europe.
const EURO_COUNTRY: Record<string, ShopCountry> = {
  'Europe/Dublin': 'IE',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL',
};

// Where she shops: the currency on her profile decides, and prices come back in it. A currency the
// catalogue has no shops for reads as the euro.
export function marketFor(
  currency: string | null | undefined,
  timezone: string | null | undefined,
): ShopMarket {
  const cur = (SHOP_CURRENCIES as readonly string[]).includes(currency ?? '')
    ? (currency as ShopCurrency)
    : 'EUR';
  if (cur !== 'EUR') return { country: COUNTRY_OF[cur], currency: cur };
  return { country: EURO_COUNTRY[timezone ?? ''] ?? 'EU', currency: 'EUR' };
}

// What a year of her level comes to, in euro: the top of each band, and a nominal figure for the
// open one.
const YEAR_EUR: Record<InvestmentLevel, number> = {
  under_500: 500,
  '500_1500': 1500,
  '1500_5000': 5000,
  '5000_plus': 12_000,
};
// The most one piece may take of that year. A heuristic of ours (research report, 16 Nov), tuned
// by hand: a coat or a bag is a quarter, a top a twelfth.
const SHARE: Record<ShopCategory, number> = {
  Tops: 0.08,
  Bottoms: 0.12,
  Dresses: 0.15,
  Shoes: 0.15,
  Outerwear: 0.25,
  Bags: 0.25,
  Accessories: 0.06,
  Swimwear: 0.08,
  Other: 0.12,
};
// Her level is asked in euro; other currencies are scaled roughly, never converted to the cent.
const PER_EURO: Record<ShopCurrency, number> = { EUR: 1, GBP: 0.85, USD: 1.1, CAD: 1.5, AUD: 1.65 };
// Without a level she is shown what the second band buys.
const DEFAULT_LEVEL: InvestmentLevel = '500_1500';

const levelOf = (level: string | null | undefined): InvestmentLevel =>
  level && level in YEAR_EUR ? (level as InvestmentLevel) : DEFAULT_LEVEL;
const round5 = (n: number): number => Math.max(5, Math.round(n / 5) * 5);

// The most a piece of this category may cost at her level, in her currency. A wall, not a
// default: nothing above it is shown (PRD: never a €5,000 bag for a €500 year).
export function priceCeiling(
  level: string | null | undefined,
  category: ShopCategory,
  currency: ShopCurrency,
): number {
  return round5(YEAR_EUR[levelOf(level)] * SHARE[category] * PER_EURO[currency]);
}

// The highest ceiling at her level: what the catalogue is asked for before each result is held to
// its own category's.
export function topCeiling(level: string | null | undefined, currency: ShopCurrency): number {
  return Math.max(...SHOP_CATEGORIES.map((c) => priceCeiling(level, c, currency)));
}

// A brand's name as two spellings of it compare: "Sézane" is "Sezane", "Me+Em" is "Me + Em".
export function brandKey(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '');
}

export interface Shoppable {
  id: string;
  brand: string | null;
  category: ShopCategory;
  price: number;
}

export const SHOP_RESULTS_MAX = 30;

// Where the catalogue's pictures are served from: the one origin a shop picture is shown from
// (the web's img-src names it, and a picture anywhere else is left out).
export const SHOP_IMAGE_ORIGIN = 'https://cdn.trychannel3.com';

// A shop picture's address as Robes keeps and shows it: https on the catalogue's CDN, without
// the query the catalogue adds to each answer (it names the request, not the picture, and the
// picture loads without it). Anything else is no picture.
export function shopPicture(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.origin === SHOP_IMAGE_ORIGIN && u.pathname.length > 1
      ? `${u.origin}${u.pathname}`.slice(0, 2048)
      : null;
  } catch {
    return null;
  }
}

// Her brands' pieces that are what she asked for. Asked of her brands alone, the catalogue
// answers with their nearest piece even when it is far off (a belt for "tote bag"), so only those
// in the category most of the open search came back in may lead. With nothing to compare, all do.
export function onTopic<T extends Shoppable>(hers: readonly T[], all: readonly T[]): T[] {
  const counts = new Map<ShopCategory, number>();
  for (const it of all) counts.set(it.category, (counts.get(it.category) ?? 0) + 1);
  const about = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  return about ? hers.filter((it) => it.category === about) : [...hers];
}

// What she is shown, in order: nothing above its category's ceiling, a piece once, and the brands
// she named first. Within each the catalogue's own order stands. What Robes may earn on a piece is
// never an input here: a paid position would have to be labelled as one (Consumer Rights Act 2022).
export function arrangeShop<T extends Shoppable>(
  items: readonly T[],
  opts: { level: string | null | undefined; currency: ShopCurrency; brands: readonly string[] },
): T[] {
  const hers = new Set(opts.brands.map(brandKey).filter(Boolean));
  const seen = new Set<string>();
  const kept = items.filter((it) => {
    if (seen.has(it.id)) return false;
    seen.add(it.id);
    return it.price > 0 && it.price <= priceCeiling(opts.level, it.category, opts.currency);
  });
  const isHers = (it: T) => it.brand !== null && hers.has(brandKey(it.brand));
  return [...kept.filter(isHers), ...kept.filter((it) => !isHers(it))].slice(0, SHOP_RESULTS_MAX);
}

// A price as a piece to find carries it ("€89", "A$120").
export function pricePoint(price: number | null, currency: string | null): string {
  if (price === null || !(price > 0)) return '';
  const sign =
    currency === 'GBP'
      ? '£'
      : currency === 'USD'
        ? '$'
        : currency === 'AUD'
          ? 'A$'
          : currency === 'CAD'
            ? 'C$'
            : '€';
  return `${sign}${price}`.slice(0, 20);
}

// The most the Shop's prompt takes (the contract's SHOP_QUERY_MAX; core imports no contracts).
export const SHOP_ASK_MAX = 120;

const askWord = (word: string): string =>
  word
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    // "Dresses" is "dress", "shoes" is "shoe"; "dress" stays whole.
    .replace(/(?<=ss|sh|ch|x)es$|(?<!s)s$/, '');

// "Shop this piece" (Shop tab design, 2 Dec): what the Shop's prompt box is filled with for a
// piece to find, from what the look knows about it — its colour, its name, its category and its
// brand when there is one — never repeating a word the name already carries ("Dresses" after
// "Tweed shift dress"), and never the catch-all "Other". Single-spaced, trimmed and held to what
// the box takes; she sends it as it is or refines it first.
export function shopAsk(piece: {
  name: string;
  colour?: string | null;
  category?: string | null;
  brand?: string | null;
}): string {
  const words = (text: string | null | undefined) => (text ?? '').split(/\s+/).filter(Boolean);
  const name = words(piece.name);
  const carried = new Set(name.map(askWord));
  const fresh = (text: string | null | undefined) =>
    words(text).filter((word) => {
      const key = askWord(word);
      if (!key || carried.has(key)) return false;
      carried.add(key);
      return true;
    });
  const colour = fresh(piece.colour);
  const category = fresh(piece.category === 'Other' ? null : piece.category?.toLowerCase());
  const brand = fresh(piece.brand);
  return [...colour, ...name, ...category, ...brand].join(' ').slice(0, SHOP_ASK_MAX).trim();
}

// The Shop prompt's send (Shop, Wardrobe & Wishlist PRD, 2 Dec, "prompt box"): it turns while a
// search is out, is the sparkle on an empty box and the arrow once there are words, and is ready
// only for words not yet sent — so it rests dimmed on the search that stands, comes back to full
// strength as she edits, and dims again once the answer lands.
export function shopSend(box: {
  words: string;
  asked: string | null;
  searching: boolean;
  min: number;
}): { glyph: 'spin' | 'arrow' | 'spark'; ready: boolean } {
  const words = box.words.trim();
  if (box.searching) return { glyph: 'spin', ready: false };
  return {
    glyph: words ? 'arrow' : 'spark',
    ready: words.length >= box.min && words !== box.asked,
  };
}

// A wish's main action (Shop, Wardrobe & Wishlist PRD, 2 Dec, "When there's no retailer"): it
// never dead-ends. With a shop link she shops it (whether the shop still sells it is the shop's
// own page to say: Robes keeps no way to ask, Annie 2 Dec); with none she finds the piece in the
// Shop. While the Shop is shut there is nothing to find in, so a wish with no link keeps Save to
// wardrobe as its one button.
export type WishAction = 'shop' | 'find' | 'save';
export function wishAction(wish: { link: boolean; shopOpen: boolean }): WishAction {
  if (wish.link) return 'shop';
  return wish.shopOpen ? 'find' : 'save';
}

// What she put in the Shop's box, when it is a link to a product page rather than words to
// search (link import handoff, 16 Dec 2026): a pasted URL goes to link import. An http(s) URL,
// or a bare domain with a path ("dior.com/en_ie/…"), read as https. Words with spaces never are.
export function shopLink(text: string): string | null {
  const t = text.trim();
  if (!t || /\s/.test(t)) return null;
  const withScheme = /^https?:\/\//i.test(t)
    ? t
    : /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\/\S/i.test(t)
      ? `https://${t}`
      : null;
  if (!withScheme) return null;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!url.hostname.includes('.')) return null;
    return url.toString();
  } catch {
    return null;
  }
}
