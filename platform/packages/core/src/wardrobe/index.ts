import {
  LEGACY_CATEGORIES,
  type LegacyCategory,
  SEASONS,
  type Season,
  type SeasonBand,
  sheetL1For,
} from '../taxonomy';

// The piece card everywhere (legacy b4b051a "the rack card as the wardrobe's row"): one anatomy
// for a list row and a grid tile, on the wardrobe and the wishlist, web and native.

export type WardrobeLayout = 'list' | 'grid';

// The phone opens on the list, the web on the grid, until she picks.
export function defaultLayout(isPhone: boolean): WardrobeLayout {
  return isPhone ? 'list' : 'grid';
}

export function isWardrobeLayout(value: unknown): value is WardrobeLayout {
  return value === 'list' || value === 'grid';
}

// The band in season on a calendar day (YYYY-MM-DD): April to September is spring/summer, as
// beta's Hero Rack (_waSeasonNow). In-season heroes lead her wardrobe; year-round ones always do.
export function seasonBandOn(date: string): Exclude<SeasonBand, 'year_round'> {
  const month = Number(date.slice(5, 7));
  return month >= 4 && month <= 9 ? 'spring_summer' : 'autumn_winter';
}

// The band the seasons she picked fall in, as the database's `private.season_band_of` derives it
// (migration 20261106150000): spring or summer alone is the spring/summer band, autumn or winter
// alone the autumn/winter one; a mix, or none, is year round. Older readers see only the band.
export function seasonBandOf(seasons: readonly Season[]): SeasonBand {
  const warm = seasons.includes('spring') || seasons.includes('summer');
  const cold = seasons.includes('autumn') || seasons.includes('winter');
  if (warm && !cold) return 'spring_summer';
  if (cold && !warm) return 'autumn_winter';
  return 'year_round';
}

// The seasons a band stands for, for a row written before the seasons column.
export function seasonsOfBand(band: SeasonBand): Season[] {
  if (band === 'spring_summer') return ['spring', 'summer'];
  if (band === 'autumn_winter') return ['autumn', 'winter'];
  return [];
}

// One spelling: each season once, in the order of the year.
export function normaliseSeasons(seasons: readonly string[]): Season[] {
  return SEASONS.filter((s) => seasons.includes(s));
}

// Eyebrow "Category · Brand": the sheet's category when the taxonomy knows the type.
export function pieceEyebrow(p: {
  category: string;
  categoryL2: string | null;
  brand: string | null;
}): { category: string; brand: string | null } {
  const category = (p.categoryL2 && sheetL1For(p.categoryL2)) || p.category || 'Other';
  const brand = p.brand?.trim() || null;
  return { category, brand };
}

// The brand rides in the eyebrow, so the name doesn't repeat it ("COS Wool coat" → "Wool coat").
export function nameWithoutBrand(label: string, brand: string | null): string {
  const b = brand?.trim();
  if (!b) return label;
  const lower = label.toLowerCase();
  const prefix = b.toLowerCase();
  if (!lower.startsWith(prefix)) return label;
  const rest = label.slice(b.length).replace(/^[\s·:–—-]+/, '');
  return rest.length > 0 ? rest : label;
}

// The category tabs: categories she has, most pieces first, ties in the canonical order.
export function rankCategories(
  counts: ReadonlyArray<{ category: string; count: number }>,
): LegacyCategory[] {
  const order = (c: string) => LEGACY_CATEGORIES.indexOf(c as LegacyCategory);
  return counts
    .filter((c): c is { category: LegacyCategory; count: number } => order(c.category) >= 0)
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count || order(a.category) - order(b.category))
    .map((c) => c.category);
}

// Counts per category from a loaded list (the wishlist holds every wish client-side).
export function countByCategory(
  items: ReadonlyArray<{ category: string }>,
): { category: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.category, (counts.get(i.category) ?? 0) + 1);
  return [...counts].map(([category, count]) => ({ category, count }));
}

// The English its own country writes a currency in, so a dollar reads "$89" where it is spent
// (en-GB wrote "US$89" and "A$89"; home country, 14 Dec). Anything else is written as in Ireland.
const PRICE_LOCALE: Record<string, string> = {
  GBP: 'en-GB',
  USD: 'en-US',
  CAD: 'en-CA',
  AUD: 'en-AU',
  NZD: 'en-NZ',
};
export const priceLocale = (currency: string | null | undefined): string =>
  PRICE_LOCALE[currency ?? ''] ?? 'en-IE';

// A wish's price on its status line ("€27.95"); nothing when there's no price.
export function formatPrice(amount: number | null, currency: string | null): string | null {
  if (amount === null || !(amount > 0)) return null;
  try {
    return new Intl.NumberFormat(priceLocale(currency), {
      style: 'currency',
      currency: currency ?? 'EUR',
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount);
  } catch {
    return amount.toFixed(2);
  }
}

// The Price drawer's currencies (beta: £ GBP / € EUR / $ USD; the dollars of the countries Robes
// opens in since 14 Dec), in the order the chips read.
export const PRICE_CURRENCIES = [
  { code: 'GBP', symbol: '£' },
  { code: 'EUR', symbol: '€' },
  { code: 'USD', symbol: '$' },
  { code: 'CAD', symbol: '$' },
  { code: 'AUD', symbol: '$' },
  { code: 'NZD', symbol: '$' },
] as const;
export type PriceCurrency = (typeof PRICE_CURRENCIES)[number]['code'];

export function isPriceCurrency(code: string | null | undefined): code is PriceCurrency {
  return PRICE_CURRENCIES.some((c) => c.code === code);
}

const GBP_REGIONS = new Set(['GB', 'UK', 'GG', 'JE', 'IM']);
const REGION_CURRENCY: Record<string, PriceCurrency> = {
  US: 'USD',
  CA: 'CAD',
  AU: 'AUD',
  NZ: 'NZD',
};

// The chip a fresh price opens on, from the device's locale ("en-GB" → GBP, "en-US" → USD,
// "en-AU" → AUD); euro otherwise, the house currency.
export function currencyForLocale(locale: string | null | undefined): PriceCurrency {
  const region = (locale ?? '')
    .split(/[-_]/)
    .slice(1)
    .find((part) => /^[A-Za-z]{2}$/.test(part))
    ?.toUpperCase();
  if (region && GBP_REGIONS.has(region)) return 'GBP';
  return REGION_CURRENCY[region ?? ''] ?? 'EUR';
}

// What she typed in the Price field as a number: "89.99", "89,99", "1,200", "€ 340". Null when it
// isn't a price (blank, negative, letters).
export function parsePriceInput(text: string): number | null {
  let t = text.replace(/[\s£€$]/g, '');
  if (!t) return null;
  if (t.includes(',') && !t.includes('.')) {
    // One comma with one or two digits after it is a decimal comma; otherwise it groups thousands.
    t = /^\d+,\d{1,2}$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '');
  } else {
    t = t.replace(/,/g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n <= 10_000_000 ? n : null;
}

// The name Robes offers when she hasn't given one (redline 06/07): the colour and the leaf of
// the category, "Navy crew neck jumper". Offered as a placeholder, never applied.
export function suggestPieceName(p: {
  colourName?: string | null;
  categoryL2?: string | null;
  categoryL3?: string | null;
}): string | null {
  const leaf = (p.categoryL3 ?? p.categoryL2 ?? '').trim();
  if (!leaf) return null;
  const colour = p.colourName?.trim();
  return colour ? `${colour} ${leaf.toLowerCase()}` : leaf;
}

// Her search (Robes MVP 3b), the same rule the server applies to `q`: the words as typed, anywhere
// in the name, the brand (or the shop a wish came from) or the category, in any case. The phone
// narrows what it holds at once; the server finds the rest.
export function matchesSearch(
  item: {
    label: string;
    brand?: string | null;
    sourceLabel?: string | null;
    category?: string | null;
    categoryL2?: string | null;
    categoryL3?: string | null;
  },
  query: string,
): boolean {
  const words = query.trim().toLowerCase();
  if (!words) return true;
  return [
    item.label,
    item.brand,
    item.sourceLabel,
    item.category,
    item.categoryL2,
    item.categoryL3,
  ].some((v) => (v ?? '').toLowerCase().includes(words));
}

// The shop a piece's link goes to, as its Shop row names it when nothing else does: the link's
// host without www ("freemans.com"). Not a link, or not http(s): nothing.
export function shopName(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'https:' && protocol !== 'http:') return null;
    return hostname.replace(/^www\./i, '') || null;
  } catch {
    return null;
  }
}
// The shop's main web address, as a blocked link's card names it (link import handoff, 16 Dec
// 2026: "www.dior.com keeps its pages private."): its host with "www." in front when the host is
// the bare domain. A host that is already a subdomain ("www2.hm.com", "uk.zara.com") is kept.
const TWO_PART_SUFFIXES = new Set(['co.uk', 'com.au', 'co.nz', 'co.jp', 'com.br', 'co.za']);
export function shopAddress(url: string | null | undefined): string | null {
  const host = shopName(url)?.toLowerCase();
  if (!host) return null;
  const parts = host.split('.');
  const bare = TWO_PART_SUFFIXES.has(parts.slice(-2).join('.')) ? 3 : 2;
  return parts.length === bare ? `www.${host}` : host;
}
// The shop a pasted link is on, as she pasted it ("dior.com/…" counts as https, as link import
// reads it): its host for analytics ("dior.com") and its web address for the blocked card.
export function pastedShop(text: string): { domain: string; address: string } | null {
  const t = text.trim();
  const url = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  const domain = shopName(url);
  const address = shopAddress(url);
  return domain && address ? { domain, address } : null;
}
export * from './length';
export * from './turn';
