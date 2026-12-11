import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { UserId } from '../../src/ids';
import { createRepositories } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

const db = createTestDb();
const { wishlist, wardrobe } = createRepositories(db);
let ann: UserId;
let bea: UserId;

beforeAll(async () => {
  ann = await createTestUser(db);
  bea = await createTestUser(db);
});
afterAll(async () => {
  await deleteTestUsers(db, ann, bea);
  await db.destroy();
});

describe('wishlist repo', () => {
  it('creates wishes with the taxonomy deciding the category and scopes them per user', async () => {
    const wish = await wishlist.create(ann, {
      label: 'Trench coat',
      categoryL2: 'coats',
      sourceUrl: 'https://shop.test/trench',
    });
    expect(wish).toMatchObject({ category: 'Outerwear', categoryL2: 'Coats', sourceType: 'url' });
    expect(await wishlist.get(bea, wish.id)).toBeUndefined();
    expect(await wishlist.update(bea, wish.id, { label: 'Mine' })).toBeUndefined();
    expect(await wishlist.remove(bea, wish.id)).toBe(false);
    expect(await wishlist.promote(bea, wish.id)).toBeUndefined();
  });

  it('keeps the picture of a piece from the Shop, and only from the catalogue CDN', async () => {
    const shop = await wishlist.create(ann, {
      label: 'Flare jeans',
      category: 'Bottoms',
      pictureUrl: 'https://cdn.trychannel3.com/stickers/abc-v2?aid=1&mid=2',
    });
    // Its category is Robes' own, and the address is kept without the catalogue's query.
    expect(shop).toMatchObject({
      category: 'Bottoms',
      pictureUrl: 'https://cdn.trychannel3.com/stickers/abc-v2',
    });
    expect((await wishlist.get(ann, shop.id))?.pictureUrl).toBe(shop.pictureUrl);
    const other = await wishlist.create(ann, {
      label: 'Wool coat',
      pictureUrl: 'https://evil.example/a.jpg',
    });
    expect(other.pictureUrl).toBeNull();
    await expect(
      sql`update app.wishlist_items set picture_url = 'http://plain.example/a' where id = ${shop.id}`.execute(
        db,
      ),
    ).rejects.toThrow(/check/);
  });

  it('files a Shop piece once while it is on her list, and per user', async () => {
    const piece = `ch3-${randomUUID().slice(0, 8)}`;
    const wish = { label: 'Draped skirt', category: 'Bottoms', price: 410, currency: 'EUR' };
    // Two taps at once, or a retry after a lost answer: one wish.
    const [a, b] = await Promise.all([
      wishlist.createFromShop(ann, piece, wish),
      wishlist.createFromShop(ann, piece, wish),
    ]);
    expect(b.id).toBe(a.id);
    expect((await wishlist.createFromShop(ann, piece, wish)).id).toBe(a.id);
    // Another user's heart on the same piece is her own wish, and never returns Ann's.
    const hers = await wishlist.createFromShop(bea, piece, wish);
    expect(hers.id).not.toBe(a.id);
    expect(await wishlist.get(bea, a.id)).toBeUndefined();
    // Let go, then hearted again: a new wish. Bought, then hearted again: a new wish too.
    expect(await wishlist.remove(ann, a.id)).toBe(true);
    const again = await wishlist.createFromShop(ann, piece, wish);
    expect(again.id).not.toBe(a.id);
    expect(await wishlist.promote(ann, again.id)).toBeDefined();
    const third = await wishlist.createFromShop(ann, piece, wish);
    expect([a.id, again.id]).not.toContain(third.id);
    await expect(wishlist.createFromShop(ann, 'x'.repeat(65), wish)).rejects.toThrow(/check/);
  });

  it('pages newest first, and never skips or repeats rows created in the same instant', async () => {
    const user = await createTestUser(db);
    const labels = ['A', 'B', 'C', 'D', 'E'];
    for (const label of labels) await wishlist.create(user, { label });
    const pageAll = async () => {
      const seen: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await wishlist.list(user, { limit: 2, cursor });
        seen.push(...page.items.map((w) => w.label));
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return seen;
    };
    // Distinct instants: strict newest-first order.
    for (const [i, label] of labels.entries()) {
      await db
        .updateTable('wishlistItems')
        .set({ createdAt: sql`now() - make_interval(secs => ${10 - i})` })
        .where('userId', '=', user)
        .where('label', '=', label)
        .execute();
    }
    expect(await pageAll()).toEqual(['E', 'D', 'C', 'B', 'A']);
    // One instant: the id tiebreak still yields every row exactly once.
    await db
      .updateTable('wishlistItems')
      .set({ createdAt: sql`now()` })
      .where('userId', '=', user)
      .execute();
    const tied = await pageAll();
    expect(tied).toHaveLength(5);
    expect([...tied].sort()).toEqual(labels);
    await deleteTestUsers(db, user);
  });

  it('soft deletes and restores', async () => {
    const wish = await wishlist.create(ann, { label: 'Loafers' });
    expect(await wishlist.remove(ann, wish.id)).toBe(true);
    expect(await wishlist.get(ann, wish.id)).toBeUndefined();
    expect((await wishlist.restore(ann, wish.id))?.id).toBe(wish.id);
  });

  // Annie, 3 Dec 2026: her heels from the Shop lost their picture on the way to her wardrobe.
  it('keeps the catalogue picture of a wish from the Shop when it becomes a piece', async () => {
    const picture = 'https://cdn.trychannel3.com/p/penelope-pump.png';
    const wish = await wishlist.create(ann, {
      label: 'Penelope High Pump',
      category: 'Shoes',
      sourceUrl: 'https://shop.test/penelope',
      pictureUrl: picture,
    });
    expect(wish.pictureUrl).toBe(picture);
    const piece = await wishlist.promote(ann, wish.id);
    expect(piece).toMatchObject({ imageAssetId: null, pictureUrl: picture });
    expect((await wardrobe.get(ann, piece?.id ?? ''))?.pictureUrl).toBe(picture);
  });

  it('promotes a wish into one piece, once, and drops it from the list', async () => {
    const wish = await wishlist.create(ann, {
      label: 'Silk scarf',
      brand: 'Maison',
      note: 'The blue one',
      colourShade: 'powder',
      colourExtra: ['optic'],
      print: 'florals',
      material: 'silk',
      price: 120,
      currency: 'EUR',
    });
    expect(wish).toMatchObject({ color: 'Powder blue', colourShade: 'powder', material: 'silk' });
    const [first, second] = await Promise.all([
      wishlist.promote(ann, wish.id),
      wishlist.promote(ann, wish.id),
    ]);
    const pieces = [first, second].filter(Boolean);
    expect(pieces).toHaveLength(1);
    expect(pieces[0]).toMatchObject({
      label: 'Silk scarf',
      brand: 'Maison',
      notes: 'The blue one',
      colourShade: 'powder',
      colourExtra: ['optic'],
      print: 'florals',
      material: 'silk',
      acquiredVia: 'wishlist',
    });
    expect(await wardrobe.get(ann, pieces[0]?.id ?? '')).toBeDefined();
    expect(await wishlist.get(ann, wish.id)).toBeUndefined();
    const { items } = await wishlist.list(ann, { limit: 50 });
    expect(items.map((w) => w.id)).not.toContain(wish.id);
  });
});
