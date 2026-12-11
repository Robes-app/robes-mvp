import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { createRepositories } from '../../src/repos';
import { createTestDb } from '../fixtures';

const db = createTestDb();
const { shopProducts } = createRepositories(db);
afterAll(() => db.destroy());

const IE = { country: 'IE', currency: 'EUR' };
const GB = { country: 'GB', currency: 'GBP' };
const piece = (id: string, price: number) => ({ id, name: 'Draped skirt', price, currency: 'EUR' });

describe('shop products (the catalogue, an hour at a time)', () => {
  it('hands back the last record of a piece in its own market only', async () => {
    const id = `ch3-${randomUUID().slice(0, 8)}`;
    await shopProducts.record(IE, [piece(id, 410), piece(id, 400)]);
    expect(await shopProducts.fresh(id, IE)).toMatchObject({ id, price: 400 });
    expect(await shopProducts.fresh(id, GB)).toBeUndefined();
    await shopProducts.record(IE, [piece(id, 390)]);
    expect(await shopProducts.fresh(id, IE)).toMatchObject({ price: 390 });
    await shopProducts.record(IE, []);
  });

  it('forgets a record once its hour is up, and clears expired ones as it writes', async () => {
    const id = `ch3-${randomUUID().slice(0, 8)}`;
    await shopProducts.record(IE, [piece(id, 410)]);
    await sql`update app.shop_products set expires_at = now() - interval '1 second'
      where product_id = ${id}`.execute(db);
    expect(await shopProducts.fresh(id, IE)).toBeUndefined();
    await shopProducts.record(IE, [piece(`ch3-${randomUUID().slice(0, 8)}`, 20)]);
    const left = await sql<{ n: number }>`select count(*)::int as n from app.shop_products
      where product_id = ${id}`.execute(db);
    expect(left.rows[0]?.n).toBe(0);
  });

  it('refuses a record outside its checks', async () => {
    const bad = (product: string, country: string, item: string) =>
      sql`insert into app.shop_products (product_id, country, currency, item, expires_at)
        values (${product}, ${country}, 'EUR', ${item}::jsonb, now())`.execute(db);
    await expect(bad('x'.repeat(65), 'IE', '{}')).rejects.toThrow(/check/);
    await expect(bad('a', 'ie', '{}')).rejects.toThrow(/check/);
    await expect(bad('a', 'IE', '[]')).rejects.toThrow(/check/);
  });

  it('keeps no one: the table has no user column', async () => {
    const cols = await sql<{
      column_name: string;
    }>`select column_name from information_schema.columns
      where table_schema = 'app' and table_name = 'shop_products'`.execute(db);
    expect(cols.rows.map((c) => c.column_name)).not.toContain('user_id');
  });
});
