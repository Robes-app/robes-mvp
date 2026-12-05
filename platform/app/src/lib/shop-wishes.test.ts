import type { Wish } from '@robes/contracts';
import { describe, expect, it } from 'vitest';
import {
  NO_SHOP_WISHES,
  type ShopWishes,
  shopHeartOn,
  shopHeartTap,
  shopWishesNext,
  shopWishOf,
  withoutWish,
} from './shop-wishes';

const wish = { id: 'wish-1', label: 'Tweed shift dress' } as Wish;
const saving = shopWishesNext(NO_SHOP_WISHES, { type: 'saving', productId: 'p1' });
const saved = shopWishesNext(saving, { type: 'saved', productId: 'p1', wish });

describe('shop wishes', () => {
  it('fills the heart at the tap, then holds the wish the piece became', () => {
    expect(shopHeartOn(NO_SHOP_WISHES, 'p1')).toBe(false);
    expect(shopHeartTap(NO_SHOP_WISHES, 'p1')).toBe('save');
    expect(shopHeartOn(saving, 'p1')).toBe(true);
    expect(shopWishOf(saving, 'p1')).toBeUndefined();
    expect(shopHeartOn(saved, 'p1')).toBe(true);
    expect(shopWishOf(saved, 'p1')).toBe(wish);
    expect(saved.busy).toEqual({});
  });

  it('never files twice: a tap while the save is in flight does nothing', () => {
    expect(shopHeartTap(saving, 'p1')).toBeNull();
    expect(shopWishesNext(saving, { type: 'saving', productId: 'p1' })).toBe(saving);
    expect(shopWishesNext(saved, { type: 'saving', productId: 'p1' })).toBe(saved);
  });

  it('empties the heart again when the save fails', () => {
    const failed = shopWishesNext(saving, { type: 'unsaved', productId: 'p1' });
    expect(failed).toEqual(NO_SHOP_WISHES);
    expect(shopHeartTap(failed, 'p1')).toBe('save');
  });

  it('saves, then removes: the heart empties at the tap and the wish is forgotten', () => {
    expect(shopHeartTap(saved, 'p1')).toBe('remove');
    const removing = shopWishesNext(saved, { type: 'removing', productId: 'p1' });
    expect(shopHeartOn(removing, 'p1')).toBe(false);
    expect(shopWishOf(removing, 'p1')).toBeUndefined();
    expect(shopHeartTap(removing, 'p1')).toBeNull();
    const removed = shopWishesNext(removing, { type: 'removed', productId: 'p1' });
    expect(removed).toEqual(NO_SHOP_WISHES);
    expect(shopHeartTap(removed, 'p1')).toBe('save');
  });

  it('keeps the wish and its heart when the removal fails', () => {
    const removing = shopWishesNext(saved, { type: 'removing', productId: 'p1' });
    const kept = shopWishesNext(removing, { type: 'kept', productId: 'p1' });
    expect(kept).toEqual(saved);
    expect(shopHeartOn(kept, 'p1')).toBe(true);
  });

  it('leaves the other pieces alone', () => {
    const other = { id: 'wish-2', label: 'Odet dress' } as Wish;
    const two: ShopWishes = shopWishesNext(saved, { type: 'saved', productId: 'p2', wish: other });
    const removed = shopWishesNext(two, { type: 'removed', productId: 'p1' });
    expect(shopWishOf(removed, 'p2')).toBe(other);
    expect(shopHeartOn(removed, 'p1')).toBe(false);
  });

  it('forgets a wish let go from its own page, by the wish it became', () => {
    expect(withoutWish('wish-1')(saved)).toEqual(NO_SHOP_WISHES);
    expect(withoutWish('wish-9')(saved)).toEqual(saved);
    expect(withoutWish('wish-1')(undefined)).toBeUndefined();
  });
});
