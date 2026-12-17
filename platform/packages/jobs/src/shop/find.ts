import {
  brandKey,
  marketFor,
  priceCeiling,
  pricePoint,
  SHOP_CATEGORIES,
  type ShopCategory,
} from '@robes/core/shop';
import type { JobLogger } from '../logger';
import type { Catalogue, CatalogueItem } from './channel3';

// Who the pieces are for, read from her profile by the job (never from its input).
export interface ShopFor {
  currency: string | null;
  timezone: string | null;
  investmentLevel: string | null;
  gender: string;
  brands: readonly string[];
}

// A piece Robes proposed in words.
export interface Wanted {
  name: string;
  category: string;
  color?: string | null;
  brand?: string | null;
  // What Robes thought it would cost ("€295"): the register to stay near.
  pricePoint?: string | null;
}

// The real piece standing in for it: what the rack shows, and the shop's page.
export interface Found {
  name: string;
  brand: string;
  retailerHint: string;
  pricePoint: string;
  url: string;
  // The catalogue's picture of it, where it has one.
  picture?: string;
}

const PER_PIECE = 12;

// The figure in a price point ("€295", "£200–300" reads as their middle); none reads as null.
export function priceIn(pricePoint: string | null | undefined): number | null {
  const figures =
    (pricePoint ?? '')
      .replace(/,/g, '')
      .match(/\d+(\.\d+)?/g)
      ?.map(Number) ?? [];
  const real = figures.filter((n) => n > 0);
  return real.length ? real.reduce((a, b) => a + b, 0) / real.length : null;
}

export const categoryOf = (category: string): ShopCategory =>
  (SHOP_CATEGORIES as readonly string[]).includes(category) ? (category as ShopCategory) : 'Other';

// Her words for the piece: its colour leads unless the name already says it.
function wordsFor(w: Wanted): string {
  const colour = w.color?.trim() ?? '';
  const name = w.name.trim();
  return colour && !name.toLowerCase().includes(colour.toLowerCase()) ? `${colour} ${name}` : name;
}

// Asked of one brand alone, the catalogue answers with that brand's nearest piece, which may be
// another garment (a cardigan for "silk camisole"): only one whose name carries the garment she
// was offered ("camisole", "trousers" as "trouser") counts.
export function sameKind(itemName: string, wantedName: string): boolean {
  const kind = wantedName
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .at(-1)
    ?.replace(/s$/, '');
  return !kind || itemName.toLowerCase().includes(kind);
}

// The one to show of what the catalogue answered: in the proposed category and at or under her
// ceiling for it; then the brand Robes named, then a brand of hers, then the rest. Within each,
// the piece nearest the price Robes had in mind, so a considered wardrobe is not answered with the
// cheapest thing that matches the words (a ceiling alone only caps); with no price in mind, the
// catalogue's first. What Robes may earn is never asked.
export function choose(
  items: readonly CatalogueItem[],
  wanted: Wanted,
  ceiling: number,
  brands: readonly string[],
): CatalogueItem | null {
  const category = categoryOf(wanted.category);
  const fits = items.filter(
    (it) => it.price <= ceiling && (category === 'Other' || it.category === category),
  );
  const named = brandKey(wanted.brand ?? '');
  const hers = new Set(brands.map(brandKey).filter(Boolean));
  const keyOf = (it: CatalogueItem) => brandKey(it.brand ?? '');
  const target = priceIn(wanted.pricePoint);
  const nearest = (among: CatalogueItem[]): CatalogueItem | undefined =>
    target === null
      ? among[0]
      : [...among].sort((a, b) => Math.abs(a.price - target) - Math.abs(b.price - target))[0];
  return (
    nearest(named ? fits.filter((it) => keyOf(it) === named) : []) ??
    nearest(fits.filter((it) => hers.has(keyOf(it)))) ??
    nearest(fits) ??
    null
  );
}

// Real pieces for the ones Robes proposes (look prompt PRD S5, Shop on): each is searched for in
// the Shop's catalogue, in her market and within her investment level's ceiling for its category
// (`priceCeiling`, the same wall as the Shop's search). One with no match, or any failure of the
// catalogue, leaves the proposal as Robes wrote it: a piece to find, as before. `open` is the
// Shop's flag; shut, nothing is asked.
export function createShopFinder(
  catalogue: Catalogue,
  open: () => Promise<boolean>,
  logger?: Pick<JobLogger, 'warn'>,
) {
  return async function find(her: ShopFor, wanted: readonly Wanted[]): Promise<(Found | null)[]> {
    if (wanted.length === 0 || !(await open())) return wanted.map(() => null);
    const market = marketFor(her.currency, her.timezone);
    const gender =
      her.gender === 'woman'
        ? ('female' as const)
        : her.gender === 'man'
          ? ('male' as const)
          : null;
    return Promise.all(
      wanted.map(async (w): Promise<Found | null> => {
        const ceiling = priceCeiling(her.investmentLevel, categoryOf(w.category), market.currency);
        try {
          const ask = { q: wordsFor(w), market, maxPrice: ceiling, gender, limit: PER_PIECE };
          // The brand Robes named is asked for by itself first: the open search rarely leads
          // with it. Where the catalogue has none of it that fits, everyone is asked.
          const brandIds = w.brand?.trim() ? await catalogue.brandIdsFor([w.brand], market) : [];
          const item =
            (brandIds.length
              ? choose(
                  (await catalogue.search({ ...ask, brandIds })).filter((it) =>
                    sameKind(it.name, w.name),
                  ),
                  w,
                  ceiling,
                  her.brands,
                )
              : null) ?? choose(await catalogue.search(ask), w, ceiling, her.brands);
          return item
            ? {
                name: item.name.slice(0, 120),
                brand: (item.brand ?? '').slice(0, 60),
                retailerHint: item.retailer.slice(0, 60),
                pricePoint: pricePoint(item.price, item.currency),
                url: item.url,
                ...(item.image ? { picture: item.image } : {}),
              }
            : null;
        } catch (err) {
          logger?.warn(
            { reason: err instanceof Error ? err.message : 'unknown' },
            'shop_find_failed',
          );
          return null;
        }
      }),
    );
  };
}
export type ShopFinder = ReturnType<typeof createShopFinder>;
