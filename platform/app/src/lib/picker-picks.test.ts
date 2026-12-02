import { describe, expect, it } from 'vitest';
import {
  NO_PICKS,
  type Picks,
  pickCount,
  pickPiece,
  pickWish,
  shopFailed,
  shopSaved,
  shopTicked,
  tickShop,
  unwished,
} from './picker-picks';

type Id = { id: string };
const none: Picks<Id, Id> = NO_PICKS;
const coat = { id: 'piece-coat' };
const scarf = { id: 'wish-scarf' };
const dress = { id: 'wish-dress' };

describe('picker picks', () => {
  it('ticks a Shop piece at once, then holds the wish it was filed as', () => {
    const ticked = tickShop(none, 'p-dress', undefined, false);
    expect(shopTicked(ticked, 'p-dress', undefined)).toBe(true);
    expect(pickCount(ticked)).toBe(1);
    const landed = shopSaved(ticked, 'p-dress', dress);
    // The look receives a wish, as from the WISHLIST tab.
    expect(landed.wishes).toEqual([dress]);
    expect(landed.saving).toEqual([]);
    expect(landed.fromShop).toEqual(['wish-dress']);
    expect(shopTicked(landed, 'p-dress', dress)).toBe(true);
    expect(pickCount(landed)).toBe(1);
  });

  it('unticks without the wish when she unticks before the save lands', () => {
    const ticked = tickShop(none, 'p-dress', undefined, false);
    const off = tickShop(ticked, 'p-dress', undefined, false);
    expect(pickCount(off)).toBe(0);
    expect(shopSaved(off, 'p-dress', dress)).toBe(off);
  });

  it('takes the tick off when the save fails', () => {
    const ticked = tickShop(none, 'p-dress', undefined, false);
    expect(pickCount(shopFailed(ticked, 'p-dress'))).toBe(0);
  });

  it('ticks a piece she saved before as its wish, and unticks it again', () => {
    const ticked = tickShop(none, 'p-dress', dress, false);
    expect(ticked.wishes).toEqual([dress]);
    expect(ticked.saving).toEqual([]);
    const off = tickShop(ticked, 'p-dress', dress, false);
    expect(off.wishes).toEqual([]);
    expect(off.fromShop).toEqual([]);
  });

  it('adds many: her pieces, wishes and Shop pieces together', () => {
    let picks = pickPiece(none, coat, false);
    picks = pickWish(picks, scarf, false);
    picks = shopSaved(tickShop(picks, 'p-dress', undefined, false), 'p-dress', dress);
    expect(pickCount(picks)).toBe(3);
    expect(picks.fromShop).toEqual(['wish-dress']);
    expect(pickCount(pickPiece(picks, coat, false))).toBe(2);
    expect(pickWish(picks, scarf, false).wishes).toEqual([dress]);
  });

  it('swaps one: a pick on any tab lets the others go', () => {
    const piece = pickPiece(none, coat, true);
    const wish = pickWish(piece, scarf, true);
    expect(wish.pieces).toEqual([]);
    expect(wish.wishes).toEqual([scarf]);
    const shop = tickShop(wish, 'p-dress', undefined, true);
    expect(shop.wishes).toEqual([]);
    expect(shop.saving).toEqual(['p-dress']);
    const other = tickShop(shop, 'p-other', undefined, true);
    expect(other.saving).toEqual(['p-other']);
    // The first save lands after she moved on: it is saved, not picked.
    expect(shopSaved(other, 'p-dress', dress)).toBe(other);
    const landed = shopSaved(other, 'p-other', { id: 'wish-other' });
    expect(pickCount(landed)).toBe(1);
    const back = pickPiece(landed, coat, true);
    expect(back.wishes).toEqual([]);
    expect(back.fromShop).toEqual([]);
    expect(back.pieces).toEqual([coat]);
    const saved = tickShop(back, 'p-dress', dress, true);
    expect(saved.pieces).toEqual([]);
    expect(saved.wishes).toEqual([dress]);
  });

  it('unticks a piece whose heart she takes off', () => {
    const picks = shopSaved(tickShop(none, 'p-dress', undefined, false), 'p-dress', dress);
    const off = unwished(picks, 'wish-dress');
    expect(off.wishes).toEqual([]);
    expect(off.fromShop).toEqual([]);
  });

  it('never counts a wish twice when it is ticked on both tabs', () => {
    const picks = pickWish(none, dress, false);
    const again = shopSaved(tickShop(picks, 'p-dress', undefined, false), 'p-dress', dress);
    expect(again.wishes).toEqual([dress]);
    expect(pickCount(again)).toBe(1);
  });
});
