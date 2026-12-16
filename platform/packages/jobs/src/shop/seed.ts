import { brandKey, type ShopMarket } from '@robes/core/shop';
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
