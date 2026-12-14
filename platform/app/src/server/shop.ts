import 'server-only';
import { ApiError } from '@robes/api';
import { ShopItem, type ShopResults, type Wish } from '@robes/contracts';
import { presenceOf } from '@robes/core/avatar';
import { currencyOf } from '@robes/core/country';
import {
  arrangeShop,
  marketFor,
  onTopic,
  priceCeiling,
  type ShopMarket,
  topCeiling,
} from '@robes/core/shop';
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
  const market = marketFor(currencyOf(profile), profile.timezone);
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
    const items = arrangeShop([...onTopic(hers, all), ...all], {
      level: profile.investmentLevel,
      currency: market.currency,
      brands,
    });
    await remember(market, items);
    return { items };
  } catch (err) {
    if (!(err instanceof CatalogueError)) throw err;
    // The provider's reason stays in the log; she reads the product's own line (SEC-31).
    logger.warn({ reason: err.message }, 'shop_search_failed');
    throw new ApiError('capacity');
  }
}

// What the catalogue said of the pieces Robes just showed her, kept an hour (repos.shopProducts):
// the heart files what she saw without asking the catalogue again, and a piece's page stands when
// the catalogue doesn't answer (10 Dec 2026: two hearts failed while the catalogue was slow). A
// write that fails costs only that; the answer she asked for still goes.
async function remember(market: ShopMarket, items: readonly ShopItem[]): Promise<void> {
  try {
    await repos.shopProducts.record(market, items);
  } catch (err) {
    logger.warn(
      { reason: err instanceof Error ? err.message : 'unknown' },
      'shop_products_record_failed',
    );
  }
}

async function remembered(productId: string, market: ShopMarket): Promise<ShopItem | null> {
  const parsed = ShopItem.safeParse(await repos.shopProducts.fresh(productId, market));
  return parsed.success && parsed.data.id === productId ? parsed.data : null;
}

// One piece in her market, and only while it is within her level: a piece above her ceiling is
// not found, on its page as in her search. Every record of it is the catalogue's, read by Robes
// (now, or within the hour); nothing the request said about it. `remembered` decides when the
// hour-old record serves: first (the heart: what she saw is what she saves), or only when the
// catalogue fails (the page: today's price where the catalogue gives it).
// shortcut: a wish keeps the link read then; the catalogue's links are good for a while, not for
// ever, and nothing refreshes a saved one yet.
async function readProduct(
  userId: UserId,
  productId: string,
  from: Catalogue | null,
  failed: string,
  rememberedFirst: boolean,
): Promise<ShopItem> {
  if (!from) throw new ApiError('disabled');
  const profile = await repos.profiles.get(userId);
  if (!profile) throw new ApiError('not_found');
  const market = marketFor(currencyOf(profile), profile.timezone);
  let item = rememberedFirst ? await remembered(productId, market) : null;
  if (!item) {
    try {
      item = await from.product(productId, market);
      if (item) await remember(market, [item]);
    } catch (err) {
      if (!(err instanceof CatalogueError)) throw err;
      logger.warn({ reason: err.message }, failed);
      item = rememberedFirst ? null : await remembered(productId, market);
      if (!item) throw new ApiError('capacity');
    }
  }
  if (!item || item.price > priceCeiling(profile.investmentLevel, item.category, market.currency)) {
    // Which of the two it was, for whoever reads the log; she reads one line either way.
    logger.info({ reason: item ? 'over_ceiling' : 'gone' }, 'shop_product_not_found');
    throw new ApiError('not_found');
  }
  return item;
}

// A Shop piece's page (Shop tab design, 2 Dec): the piece read again by its id.
export const shopProduct = (
  userId: UserId,
  productId: string,
  from: Catalogue | null = catalogue,
): Promise<ShopItem> => readProduct(userId, productId, from, 'shop_product_failed', false);

// The heart on a Shop piece (PRD H6): the wish carries the catalogue's price, link and picture of
// the piece and nothing the request said about it, and is filed only while it is within her
// level. Filed once: a repeat (a second tap, the client's retry after a lost answer) returns the
// wish it already is.
export async function wishFromShop(
  userId: UserId,
  productId: string,
  from: Catalogue | null = catalogue,
): Promise<Wish> {
  const item = await readProduct(userId, productId, from, 'shop_wish_failed', true);
  return toWish(
    userId,
    await repos.wishlist.createFromShop(userId, item.id, {
      label: item.name.slice(0, 120),
      category: item.category,
      brand: item.brand?.slice(0, 80) ?? null,
      price: item.price,
      currency: item.currency,
      sourceUrl: item.url,
      sourceLabel: item.retailer,
      pictureUrl: item.image,
    }),
  );
}
