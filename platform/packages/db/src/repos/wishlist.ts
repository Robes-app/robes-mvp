import { resolveTaxonomy } from '@robes/core';
import { shade } from '@robes/core/colour';
import { shopPicture } from '@robes/core/shop';
import { type Insertable, sql, type Updateable } from 'kysely';
import type { Db } from '../client';
import type { WishlistItems } from '../database.types';
import type { UserId } from '../ids';
import { afterCursor, createdMs, toPage } from './paging';
import { PIECE_COLUMNS } from './wardrobe';

export const WISH_COLUMNS = [
  'id',
  'label',
  'category',
  'categoryL2',
  'categoryL3',
  'color',
  'colourShade',
  'colourExtra',
  'print',
  'material',
  'brand',
  'note',
  'imageAssetId',
  'price',
  'currency',
  'size',
  'sourceType',
  'sourceLabel',
  'sourceUrl',
  'pictureUrl',
  'createdAt',
  'updatedAt',
] as const;

export interface WishFields {
  label?: string;
  categoryL2?: string | null;
  categoryL3?: string | null;
  color?: string | null;
  colourShade?: string | null;
  colourExtra?: string[];
  print?: string | null;
  material?: string | null;
  brand?: string | null;
  note?: string | null;
  price?: number | null;
  currency?: string | null;
  size?: string | null;
  sourceUrl?: string | null;
  sourceLabel?: string | null;
}

// The catalogue's picture of a piece from the Shop: Robes' own to set, never part of her edits.
type ShopFields = { category?: string; pictureUrl?: string | null };

// Same rule as pieces: the taxonomy decides the legacy category.
function withTaxonomy(fields: WishFields): Updateable<WishlistItems> {
  const out: Updateable<WishlistItems> = { ...fields };
  if (fields.categoryL2 !== undefined) {
    const tax = fields.categoryL2 ? resolveTaxonomy(fields.categoryL2, fields.categoryL3) : null;
    out.category = tax?.category ?? 'Other';
    out.categoryL2 = tax?.categoryL2 ?? null;
    out.categoryL3 = tax?.categoryL3 ?? null;
  }
  if (fields.colourShade) out.color = shade(fields.colourShade)?.name ?? fields.color ?? null;
  return out;
}

// One wish written, here or inside another repository's transaction (a look's Save files its
// proposals, plan 2026-11-09 R1). Robes' category stands unless an L2 decides it (withTaxonomy).
export function insertWish(
  db: Db,
  userId: UserId,
  wish: WishFields & ShopFields & { label: string; imageAssetId?: string | null },
) {
  return db
    .insertInto('wishlistItems')
    .values(wishValues(userId, wish))
    .returning(WISH_COLUMNS)
    .executeTakeFirstOrThrow();
}

function wishValues(
  userId: UserId,
  wish: WishFields & ShopFields & { label: string; imageAssetId?: string | null },
): Insertable<WishlistItems> {
  const { category, pictureUrl, ...fields } = wish;
  return {
    ...(category ? { category } : {}),
    ...withTaxonomy(fields),
    userId,
    label: wish.label,
    imageAssetId: wish.imageAssetId ?? null,
    // Only an address on the catalogue's CDN is kept (`shopPicture`).
    pictureUrl: shopPicture(pictureUrl),
    sourceType: wish.sourceUrl ? 'url' : 'photo',
  };
}

// Wishlist: pieces she wants. Promoted ("I bought this") and deleted wishes leave the list.
export function wishlistRepo(db: Db) {
  const active = () =>
    db
      .selectFrom('wishlistItems')
      .where('deletedAt', 'is', null)
      .where('promotedItemId', 'is', null);

  return {
    async list(userId: UserId, q: { limit: number; cursor?: string | undefined }) {
      let query = active()
        .select(WISH_COLUMNS)
        .where('userId', '=', userId)
        .orderBy(createdMs, 'desc')
        .orderBy('id', 'desc')
        .limit(q.limit + 1);
      const after = afterCursor(q.cursor);
      if (after) query = query.where(after);
      return toPage(await query.execute(), q.limit);
    },

    get(userId: UserId, id: string) {
      return active()
        .select(WISH_COLUMNS)
        .where('userId', '=', userId)
        .where('id', '=', id)
        .executeTakeFirst();
    },

    // `category` is Robes' own (a piece from the Shop); her request never names one.
    create(
      userId: UserId,
      wish: WishFields & ShopFields & { label: string; imageAssetId?: string | null },
    ) {
      return insertWish(db, userId, wish);
    },

    // A piece from the Shop, filed once: while a wish of this catalogue piece is on her list, a
    // repeat (a second tap, a retry after a lost answer) returns it instead of a second one.
    async createFromShop(
      userId: UserId,
      shopProductId: string,
      wish: WishFields & ShopFields & { label: string },
    ) {
      // The conflict target names the partial unique index's own predicate, so Postgres uses it.
      const filed = await db
        .insertInto('wishlistItems')
        .values({ ...wishValues(userId, wish), shopProductId })
        .onConflict((oc) =>
          oc
            .columns(['userId', 'shopProductId'])
            .where('shopProductId', 'is not', null)
            .where('deletedAt', 'is', null)
            .where('promotedItemId', 'is', null)
            .doNothing(),
        )
        .returning(WISH_COLUMNS)
        .executeTakeFirst();
      if (filed) return filed;
      return active()
        .select(WISH_COLUMNS)
        .where('userId', '=', userId)
        .where('shopProductId', '=', shopProductId)
        .executeTakeFirstOrThrow();
    },

    // Wishes kept from a photo read, each holding its piece's crop. The crop is the piece's
    // identity: a retried filing returns the wish already holding it instead of a second one.
    async createFromRead(
      userId: UserId,
      wishes: ReadonlyArray<WishFields & { label: string; category: string; imageAssetId: string }>,
    ) {
      if (wishes.length === 0) return [];
      return db.transaction().execute(async (trx) => {
        const crops = wishes.map((w) => w.imageAssetId);
        const existing = await trx
          .selectFrom('wishlistItems')
          .select(WISH_COLUMNS)
          .where('userId', '=', userId)
          .where('imageAssetId', 'in', crops)
          .where('deletedAt', 'is', null)
          .execute();
        const held = new Map(existing.map((w) => [w.imageAssetId, w]));
        const out = [];
        for (const wish of wishes) {
          const kept = held.get(wish.imageAssetId);
          if (kept) {
            out.push(kept);
            continue;
          }
          out.push(
            await trx
              .insertInto('wishlistItems')
              .values({
                // Robes' category stands unless an L2 decides it (withTaxonomy).
                ...withTaxonomy(wish),
                userId,
                label: wish.label,
                imageAssetId: wish.imageAssetId,
                sourceType: 'photo',
              })
              .returning(WISH_COLUMNS)
              .executeTakeFirstOrThrow(),
          );
        }
        return out;
      });
    },

    async update(userId: UserId, id: string, fields: WishFields) {
      const values = withTaxonomy(fields);
      if (Object.keys(values).length === 0) return this.get(userId, id);
      return db
        .updateTable('wishlistItems')
        .set(values)
        .where('userId', '=', userId)
        .where('id', '=', id)
        .where('deletedAt', 'is', null)
        .where('promotedItemId', 'is', null)
        .returning(WISH_COLUMNS)
        .executeTakeFirst();
    },

    async remove(userId: UserId, id: string): Promise<boolean> {
      const res = await db
        .updateTable('wishlistItems')
        .set({ deletedAt: sql`now()` })
        .where('userId', '=', userId)
        .where('id', '=', id)
        .where('deletedAt', 'is', null)
        .where('promotedItemId', 'is', null)
        .executeTakeFirst();
      return res.numUpdatedRows > 0n;
    },

    restore(userId: UserId, id: string) {
      return db
        .updateTable('wishlistItems')
        .set({ deletedAt: null })
        .where('userId', '=', userId)
        .where('id', '=', id)
        .where('deletedAt', 'is not', null)
        .returning(WISH_COLUMNS)
        .executeTakeFirst();
    },

    // "I bought this": the wish becomes a piece in one transaction; the row lock makes a
    // double tap promote once.
    async promote(userId: UserId, id: string) {
      return db.transaction().execute(async (trx) => {
        const wish = await trx
          .selectFrom('wishlistItems')
          .selectAll()
          .where('userId', '=', userId)
          .where('id', '=', id)
          .where('deletedAt', 'is', null)
          .where('promotedItemId', 'is', null)
          .forUpdate()
          .executeTakeFirst();
        if (!wish) return undefined;
        const piece = await trx
          .insertInto('wardrobeItems')
          .values({
            userId,
            label: wish.label,
            category: wish.category,
            categoryL2: wish.categoryL2,
            categoryL3: wish.categoryL3,
            color: wish.color,
            colourShade: wish.colourShade,
            colourExtra: wish.colourExtra,
            print: wish.print,
            material: wish.material,
            brand: wish.brand,
            notes: wish.note,
            imageAssetId: wish.imageAssetId,
            // A wish from the Shop keeps the catalogue's picture as a piece (Annie, 3 Dec).
            pictureUrl: wish.pictureUrl,
            price: wish.price,
            currency: wish.currency,
            size: wish.size,
            status: 'ready',
            acquiredVia: 'wishlist',
          })
          .returning(PIECE_COLUMNS)
          .executeTakeFirstOrThrow();
        await trx
          .updateTable('wishlistItems')
          .set({ promotedItemId: piece.id })
          .where('userId', '=', userId)
          .where('id', '=', id)
          .execute();
        return piece;
      });
    },
  };
}
