import 'server-only';
import { ApiError } from '@robes/api';
import type { ShopItem, ShopResults, Wish } from '@robes/contracts';
import { presenceOf } from '@robes/core/avatar';
import { arrangeShop, marketFor, onTopic, priceCeiling, topCeiling } from '@robes/core/shop';
import type { UserId } from '@robes/db';
import { type Catalogue, CatalogueError, createChannel3 } from '@robes/jobs';
import { repos } from './db';
import { env } from './env';
import { logger } from './logger';
import { toWish } from './wishlist';

const HERS_LIMIT = 12;
const ALL_LIMIT = 30;

const catalogue: Catalogue | null = env.CHANNEL3_API_KEY
  ? createChannel3(env.CHANNEL3_API_KEY)
  : null;

// Her search (look prompt PRD H): two asks of the catalogue side by side — the brands she named,
// then everyone — each within the most her investment level allows, then arranged by the core
// rules (her brands' pieces that are on topic first, each piece under its own category's ceiling). Everything about her is
// read here from her profile; the request carries her words alone.
export async function searchShop(
  userId: UserId,
  q: string,
  from: Catalogue | null = catalogue,
): Promise<ShopResults> {
  if (!from) throw new ApiError('disabled');
  const profile = await repos.profiles.get(userId);
  if (!profile) throw new ApiError('not_found');
  const market = marketFor(profile.currency, profile.timezone);
  const presence = presenceOf(profile.genderIdentity);
  const brands = profile.styleBrands ?? [];
  const ask = {
    q,
    market,
    maxPrice: topCeiling(profile.investmentLevel, market.currency),
    gender:
      presence === 'woman' ? ('female' as const) : presence === 'man' ? ('male' as const) : null,
  };
  try {
    const brandIds = await from.brandIdsFor(brands, market);
    const [hers, all] = await Promise.all([
      brandIds.length ? from.search({ ...ask, brandIds, limit: HERS_LIMIT }) : [],
      from.search({ ...ask, limit: ALL_LIMIT }),
    ]);
    return {
      items: arrangeShop([...onTopic(hers, all), ...all], {
        level: profile.investmentLevel,
        currency: market.currency,
        brands,
      }),
    };
  } catch (err) {
    if (!(err instanceof CatalogueError)) throw err;
    // The provider's reason stays in the log; she reads the product's own line (SEC-31).
    logger.warn({ reason: err.message }, 'shop_search_failed');
    throw new ApiError('capacity');
  }
}

// The heart on a Shop piece (PRD H6): the piece is read again from the catalogue by its id, so the
// wish carries today's price, link and picture and nothing the request said about it, and it is
// filed only while it is still within her level.
// shortcut: a wish keeps the link read now; the catalogue's links are good for a while, not for
// ever, and nothing refreshes a saved one yet.
// One piece as the catalogue holds it now, in her market and only while it is within her level:
// a piece above her ceiling is not found, on its page as in her search.
async function readProduct(
  userId: UserId,
  productId: string,
  from: Catalogue | null,
  failed: string,
): Promise<ShopItem> {
  if (!from) throw new ApiError('disabled');
  const profile = await repos.profiles.get(userId);
  if (!profile) throw new ApiError('not_found');
  const market = marketFor(profile.currency, profile.timezone);
  let item: Awaited<ReturnType<Catalogue['product']>>;
  try {
    item = await from.product(productId, market);
  } catch (err) {
    if (!(err instanceof CatalogueError)) throw err;
    logger.warn({ reason: err.message }, failed);
    throw new ApiError('capacity');
  }
  if (!item || item.price > priceCeiling(profile.investmentLevel, item.category, market.currency)) {
    // Which of the two it was, for whoever reads the log; she reads one line either way.
    logger.info({ reason: item ? 'over_ceiling' : 'gone' }, 'shop_product_not_found');
    throw new ApiError('not_found');
  }
  return item;
}

// A Shop piece's page (Shop tab design, 2 Dec): the piece read again by its id, never stored.
export const shopProduct = (
  userId: UserId,
  productId: string,
  from: Catalogue | null = catalogue,
): Promise<ShopItem> => readProduct(userId, productId, from, 'shop_product_failed');

export async function wishFromShop(
  userId: UserId,
  productId: string,
  from: Catalogue | null = catalogue,
): Promise<Wish> {
  const item = await readProduct(userId, productId, from, 'shop_wish_failed');
  return toWish(
    userId,
    await repos.wishlist.create(userId, {
      label: item.name.slice(0, 120),
      category: item.category,
      brand: item.brand?.slice(0, 80) ?? null,
      price: item.price,
      currency: item.currency,
      sourceUrl: item.url,
      sourceLabel: item.retailer,
      pictureUrl: item.image,
      shopProductId: item.id,
    }),
  );
}
