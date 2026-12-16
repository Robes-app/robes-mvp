import type { ShopCountry, ShopCurrency, ShopMarket } from '../shop';

// Seeded drops (plan "Seeded Christmas looks", 23 Nov): which drops are live on a day, which have
// ended, and what price a seeded piece shows her.

export interface SeedWindow {
  seedId: string;
  liveFrom: string;
  liveUntil: string;
}

// `today` is her calendar date (YYYY-MM-DD). A drop is live from its first day to its last,
// inclusive; the day after, it has ended and her unsaved looks from it go. A drop is ended early
// by moving its last day, never by deleting its file: the file is what retires its looks.
export function seedStates(
  drops: readonly SeedWindow[],
  today: string,
): { live: string[]; ended: string[] } {
  const live: string[] = [];
  const ended: string[] = [];
  for (const d of drops) {
    if (today > d.liveUntil) ended.push(d.seedId);
    else if (today >= d.liveFrom) live.push(d.seedId);
  }
  return { live, ended };
}

const SIGNS: Record<string, string> = { EUR: '€', GBP: '£' };

// The piece's price in her currency, in whole units as a look's rows print it ("£48", "€62");
// empty when the drop has none in it. Robes never converts: the sheet already holds both.
export function seedPricePoint(prices: { EUR?: number; GBP?: number }, currency: string): string {
  const amount = currency === 'GBP' ? prices.GBP : currency === 'EUR' ? prices.EUR : undefined;
  const sign = SIGNS[currency];
  if (amount === undefined || !sign) return '';
  return `${sign}${Math.round(amount)}`;
}

// The shop link for her market: the UK page for a GBP account, the Irish page for every other,
// each falling back to the other; none when the drop has neither.
export function seedUrl(urls: { uk: string | null; ie: string | null }, currency: string) {
  return currency === 'GBP' ? (urls.uk ?? urls.ie) : (urls.ie ?? urls.uk);
}

// Every market a drop's pieces are found in (docs/runbooks/seed-drops.md): each of the Shop's
// markets (`marketFor`), so a member sees her own shop's link and price in her own currency.
export const SEED_MARKETS: readonly ShopMarket[] = [
  { country: 'GB', currency: 'GBP' },
  { country: 'IE', currency: 'EUR' },
  { country: 'FR', currency: 'EUR' },
  { country: 'DE', currency: 'EUR' },
  { country: 'ES', currency: 'EUR' },
  { country: 'IT', currency: 'EUR' },
  { country: 'NL', currency: 'EUR' },
  { country: 'EU', currency: 'EUR' },
  { country: 'US', currency: 'USD' },
  { country: 'AU', currency: 'AUD' },
  { country: 'CA', currency: 'CAD' },
];

// A piece in one market: the catalogue's link (through Channel3) and its price there.
export interface SeedOffer {
  url: string;
  price: number;
  currency: ShopCurrency;
}

// Her market's offer; else, for the euro, Ireland's, then Europe's, then any in euro; else none,
// and the drop's own links stand.
export function seedOffer(
  offers: Partial<Record<ShopCountry, SeedOffer>>,
  market: ShopMarket,
): SeedOffer | null {
  const own = offers[market.country];
  if (own) return own;
  if (market.currency !== 'EUR') return null;
  return offers.IE ?? offers.EU ?? Object.values(offers).find((o) => o?.currency === 'EUR') ?? null;
}
