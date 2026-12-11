'use client';

import { queryKeys, useApiClient } from '@robes/api-client/react';
import type { ShopItem, Wish } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { useToast } from '@robes/ui';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useAnalytics } from '@/components/analytics-provider';
import { errorCopy } from '@/lib/error-copy';
import { useSessionValue } from '@/lib/session-value';
import {
  NO_SHOP_WISHES,
  SHOP_WISHES_KEY,
  type ShopWishes,
  type ShopWishMove,
  shopHeartOn,
  shopHeartTap,
  shopWishesNext,
  shopWishOf,
} from '@/lib/shop-wishes';

const copy = wardrobe.shop;

// The saves in flight, so the heart and a tick on the same piece wait on one call.
const saving = new WeakMap<QueryClient, Map<string, Promise<Wish>>>();

// The one store for which Shop pieces she has saved (Shop tab design, 2 Dec): the Shop tab, a Shop
// piece's page and the picker's SHOP tab read and write it, so a heart filled on one is filled on
// all. The heart fills at the tap and empties again if the save fails.
// shortcut: remembered for the visit only. A later visit does not know a piece she saved before,
// so its heart reads empty; a tap answers with the wish she has (the server files a piece once).
// Native twin: useShopWishes in mobile/src/features/shop/shop-wishes.ts.
export function useShopWishes(surface: 'wardrobe' | 'swap' | 'add') {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { track } = useAnalytics().analytics;
  const [state] = useSessionValue<ShopWishes>(SHOP_WISHES_KEY, NO_SHOP_WISHES);
  const now = () => queryClient.getQueryData<ShopWishes>(SHOP_WISHES_KEY) ?? NO_SHOP_WISHES;
  const move = (next: ShopWishMove) =>
    queryClient.setQueryData(SHOP_WISHES_KEY, shopWishesNext(now(), next));
  const refreshWishlist = () =>
    void queryClient.invalidateQueries({ queryKey: queryKeys.route('wishlist.list') });

  // Files the piece to her wishlist, once: a piece already saved answers with its wish, and one
  // being saved with the call in flight. Rejects when the save fails, after saying so.
  const save = (item: ShopItem): Promise<Wish> => {
    const productId = item.id;
    const has = shopWishOf(now(), productId);
    if (has) return Promise.resolve(has);
    const flights = saving.get(queryClient) ?? new Map<string, Promise<Wish>>();
    saving.set(queryClient, flights);
    const flying = flights.get(productId);
    if (flying) return flying;
    move({ type: 'saving', productId });
    const call = api
      .call('shop.wish', { input: { productId } })
      .then(
        (wish) => {
          move({ type: 'saved', productId, wish });
          refreshWishlist();
          toast({ message: copy.wished });
          track('shop_wishlisted', { surface });
          return wish;
        },
        (err) => {
          move({ type: 'unsaved', productId });
          // The Shop's own words for a piece it no longer holds, or a catalogue that didn't answer.
          toast({
            message:
              err.code === 'not_found'
                ? copy.gone
                : err.code === 'capacity'
                  ? copy.unreachable
                  : errorCopy(err),
          });
          throw err;
        },
      )
      .finally(() => flights.delete(productId));
    flights.set(productId, call);
    return call;
  };

  const remove = (productId: string, wish: Wish) => {
    move({ type: 'removing', productId });
    api.call('wishlist.delete', { params: { id: wish.id } }).then(
      () => {
        move({ type: 'removed', productId });
        refreshWishlist();
        toast({ message: copy.unwished });
      },
      (err) => {
        move({ type: 'kept', productId });
        toast({ message: errorCopy(err) });
      },
    );
  };

  return {
    // The heart, filled: saved, or being saved.
    on: (productId: string): boolean => shopHeartOn(state, productId),
    wishOf: (productId: string): Wish | undefined => shopWishOf(state, productId),
    save,
    // The heart's tap: saves a piece not saved, lets a saved one go.
    toggle: (item: ShopItem) => {
      const tap = shopHeartTap(now(), item.id);
      const wish = now().saved[item.id];
      if (tap === 'save') void save(item).catch(() => undefined);
      else if (tap === 'remove' && wish) remove(item.id, wish);
    },
  };
}
export type ShopWishStore = ReturnType<typeof useShopWishes>;
