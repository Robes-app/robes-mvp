import type { Wish } from '@robes/contracts';
import { type ShopWishMap, shopWishesNext } from '../src/features/shop/shop-wishes';

jest.mock('../src/lib/auth-client', () => ({ authClient: { getCookie: () => null } }));

const wish = (id: string) => ({ id, label: 'Flare jeans' }) as Wish;

// The store behind every Shop heart: productId → the wish it became (null while it is filed).
test('a save fills the heart at once, then holds the wish', () => {
  const saving = shopWishesNext({}, { type: 'saving', productId: 'p1' });
  expect(saving).toEqual({ p1: null });
  expect(shopWishesNext(saving, { type: 'saved', productId: 'p1', wish: wish('w1') })).toEqual({
    p1: wish('w1'),
  });
});

test('a second save of a saved piece changes nothing', () => {
  const map: ShopWishMap = { p1: wish('w1') };
  expect(shopWishesNext(map, { type: 'saving', productId: 'p1' })).toBe(map);
});

test('a failed save, or the heart taken off, empties it; a failed removal puts the wish back', () => {
  const map: ShopWishMap = { p1: wish('w1'), p2: null };
  expect(shopWishesNext(map, { type: 'dropped', productId: 'p2' })).toEqual({ p1: wish('w1') });
  const gone = shopWishesNext(map, { type: 'dropped', productId: 'p1' });
  expect(gone).toEqual({ p2: null });
  expect(shopWishesNext(gone, { type: 'kept', productId: 'p1', wish: wish('w1') })).toEqual(map);
});

test('a wish let go from its own page empties the heart of the piece it came from', () => {
  const map: ShopWishMap = { p1: wish('w1'), p2: wish('w2'), p3: null };
  expect(shopWishesNext(map, { type: 'wishGone', wishId: 'w1' })).toEqual({
    p2: wish('w2'),
    p3: null,
  });
});
