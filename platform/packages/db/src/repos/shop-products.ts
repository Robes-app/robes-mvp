import { sql } from 'kysely';
import type { Db } from '../client';

// How long a catalogue read stands in for asking again: long enough for her to heart what her
// search showed, short enough that its price and link are still the shop's.
export const SHOP_PRODUCT_TTL_SECONDS = 60 * 60;
// Expired rows cleared with each write: more than a search ever brings, so the table stays small.
const PRUNE_EACH_WRITE = 100;

export interface ShopMarketKey {
  country: string;
  currency: string;
}

// The catalogue's records of pieces as Robes last read them, per market (migration
// shop_wish_once). The catalogue's data, not hers: no user id, nor what she searched for. The
// record is held as the caller gave it and handed back as unknown, for the caller to parse.
export function shopProductsRepo(db: Db) {
  return {
    async record(
      market: ShopMarketKey,
      items: ReadonlyArray<{ id: string } & Record<string, unknown>>,
    ): Promise<void> {
      if (items.length === 0) return;
      // The last record of a piece wins when one write holds it twice.
      const byId = new Map(items.map((item) => [item.id, item]));
      const expiresAt = sql<Date>`now() + make_interval(secs => ${SHOP_PRODUCT_TTL_SECONDS})`;
      await db
        .insertInto('shopProducts')
        .values(
          [...byId.values()].map((item) => ({
            productId: item.id,
            country: market.country,
            currency: market.currency,
            item: JSON.stringify(item),
            expiresAt,
          })),
        )
        .onConflict((oc) =>
          oc.columns(['productId', 'country', 'currency']).doUpdateSet((eb) => ({
            item: eb.ref('excluded.item'),
            readAt: sql<Date>`now()`,
            expiresAt: eb.ref('excluded.expiresAt'),
          })),
        )
        .execute();
      await sql`delete from app.shop_products where ctid in (
        select ctid from app.shop_products where expires_at < now() limit ${PRUNE_EACH_WRITE})`.execute(
        db,
      );
    },

    // The record of one piece in one market, while it is fresh; undefined once it has expired.
    async fresh(productId: string, market: ShopMarketKey): Promise<unknown> {
      const row = await db
        .selectFrom('shopProducts')
        .select('item')
        .where('productId', '=', productId)
        .where('country', '=', market.country)
        .where('currency', '=', market.currency)
        .where('expiresAt', '>', sql<Date>`now()`)
        .executeTakeFirst();
      return row?.item;
    },
  };
}
