import { SEED_MARKETS, type SeedOffer } from '@robes/core/seeds';
import { brandKey, type ShopCountry, type ShopMarket } from '@robes/core/shop';
import type { Catalogue, CatalogueItem } from './channel3';
import { categoryOf, sameKind } from './find';

// A piece of a seeded drop, found in the Shop's catalogue (docs/runbooks/seed-drops.md), so its
// link goes through Channel3 (what Robes may earn on it is recorded) and its picture is the
// catalogue's. Liberty names it by her product link, or in words alone.
export interface SeedWant {
  name: string;
  category: string;
  brand: string | null;
  // The shop her link is on, for this market; null when she named the piece in words alone.
  host: string | null;
}

const PER_SEED = 20;
// No ceiling for a stylist's pick: the catalogue only needs a number.
const NO_CEILING = 100_000;

const hostOf = (domain: string) => domain.toLowerCase().replace(/^www\./, '');

// The catalogue's piece for the one she chose, else null. With her link, only the same shop's
// piece of the same garment counts (another shop's may be another piece); in words alone, the
// brand she named, then the first of the same garment. Never by what Robes may earn.
export function matchSeed(items: readonly CatalogueItem[], want: SeedWant): CatalogueItem | null {
  const category = categoryOf(want.category);
  const fits = items.filter(
    (it) => (category === 'Other' || it.category === category) && sameKind(it.name, want.name),
  );
  if (want.host) {
    const host = hostOf(want.host);
    return fits.find((it) => hostOf(it.domain) === host) ?? null;
  }
  const named = brandKey(want.brand ?? '');
  return (named && fits.find((it) => brandKey(it.brand ?? '') === named)) || fits[0] || null;
}

// Asked of her brand first, then openly, as the styling jobs ask.
export async function findSeedPiece(
  catalogue: Catalogue,
  want: SeedWant,
  market: ShopMarket,
): Promise<CatalogueItem | null> {
  const q = [want.brand, want.name].filter(Boolean).join(' ');
  const ask = { q, market, maxPrice: NO_CEILING, gender: null, limit: PER_SEED };
  const brandIds = want.brand ? await catalogue.brandIdsFor([want.brand], market) : [];
  return (
    (brandIds.length ? matchSeed(await catalogue.search({ ...ask, brandIds }), want) : null) ??
    matchSeed(await catalogue.search(ask), want)
  );
}

// Her pick in every market, so a member sees it in her own shop and currency: the catalogue's own
// product where it is sold there (its link and price fresh for that market), else the same brand's
// same garment there; else the market is left out and landing falls back (`seedOffer`). Another
// brand's piece is never put in its place.
export async function seedOffers(
  catalogue: Catalogue,
  anchor: CatalogueItem,
  want: SeedWant,
  markets: readonly ShopMarket[] = SEED_MARKETS,
  onError: (market: ShopMarket, err: unknown) => void = () => {},
): Promise<Partial<Record<ShopCountry, SeedOffer>>> {
  const brand = anchor.brand ?? want.brand;
  const sameBrand = async (market: ShopMarket) => {
    if (!brand) return null;
    const brandIds = await catalogue.brandIdsFor([brand], market);
    if (!brandIds.length) return null;
    const q = [brand, want.name].join(' ');
    const items = await catalogue.search({
      q,
      market,
      maxPrice: NO_CEILING,
      gender: null,
      limit: PER_SEED,
      brandIds,
    });
    const found = matchSeed(items, { ...want, brand, host: null });
    return found && brandKey(found.brand ?? '') === brandKey(brand) ? found : null;
  };
  const offers: Partial<Record<ShopCountry, SeedOffer>> = {};
  for (const market of markets) {
    try {
      const item = (await catalogue.product(anchor.id, market)) ?? (await sameBrand(market));
      if (item && item.currency === market.currency && item.price > 0)
        offers[market.country] = { url: item.url, price: item.price, currency: market.currency };
    } catch (err) {
      onError(market, err);
    }
  }
  return offers;
}
