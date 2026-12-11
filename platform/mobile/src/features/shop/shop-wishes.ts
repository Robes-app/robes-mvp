import { queryKeys, useApiClient } from '@robes/api-client/react';
import type { ShopItem, Wish } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { useToast } from '@robes/ui-native';
import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { nativeAnalytics } from '@/lib/analytics';
import { errorMessage } from '@/lib/errors';
import type { ShopSurface } from './ShopParts';

const copy = wardrobe.shop;

// A piece the catalogue no longer holds (or no longer sells in her market) cannot be saved, and
// a catalogue that doesn't answer is the Shop's, not Robes': both say so in the Shop's own words.
const inShopWords = (err: unknown, other: string): string => {
  const code = (err as { code?: string } | null)?.code;
  return code === 'not_found' ? copy.gone : code === 'capacity' ? copy.unreachable : other;
};

// Which Shop pieces she has saved, by the catalogue's id: the wish each became, or null while it
// is being filed (the heart is already full).
export type ShopWishMap = Readonly<Record<string, Wish | null>>;

export type ShopWishEvent =
  | { type: 'saving'; productId: string }
  | { type: 'saved'; productId: string; wish: Wish }
  // The save failed, or the wish was let go.
  | { type: 'dropped'; productId: string }
  // A removal that failed puts the wish back.
  | { type: 'kept'; productId: string; wish: Wish }
  // A wish let go from somewhere else (its own page, the Wishlist), by the wish's id.
  | { type: 'wishGone'; wishId: string };

export function shopWishesNext(map: ShopWishMap, event: ShopWishEvent): ShopWishMap {
  switch (event.type) {
    case 'saving':
      // A piece already saved stays the wish it is.
      return event.productId in map ? map : { ...map, [event.productId]: null };
    case 'saved':
    case 'kept':
      return { ...map, [event.productId]: event.wish };
    case 'dropped': {
      const { [event.productId]: _gone, ...rest } = map;
      return rest;
    }
    case 'wishGone':
      return Object.fromEntries(Object.entries(map).filter(([, w]) => w?.id !== event.wishId));
  }
}

// shortcut: the map lives in the query cache, so it is remembered for the session only; a later
// visit does not know a piece she saved before, and its heart starts empty (a tap then answers
// with the wish she already has: the server files a piece once).
export const shopWishesKey = ['shop', 'wishes'] as const;

const read = (queryClient: QueryClient): ShopWishMap =>
  queryClient.getQueryData<ShopWishMap>(shopWishesKey) ?? {};

// What is on its way for a piece, so a second tap never files or removes twice.
const inFlight = new WeakMap<QueryClient, Map<string, Promise<Wish | null>>>();
function flights(queryClient: QueryClient): Map<string, Promise<Wish | null>> {
  let map = inFlight.get(queryClient);
  if (!map) {
    map = new Map();
    inFlight.set(queryClient, map);
  }
  return map;
}

// The one store behind every Shop heart (Shop tab design, 2 Dec): the Shop tab, a Shop piece's
// page and the picker's SHOP tab agree on what she has saved. Save files the piece to her
// wishlist (`shop.wish` reads it again by id); the heart fills at once and empties again if the
// save fails. Web twin: useShopWishes in app/src/components/shop/shop-wishes.ts.
export function useShopWishes(surface: ShopSurface) {
  const api = useApiClient();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: map = {} } = useQuery<ShopWishMap>({
    queryKey: shopWishesKey,
    queryFn: () => read(queryClient),
    initialData: () => read(queryClient),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });
  const move = (event: ShopWishEvent) =>
    queryClient.setQueryData<ShopWishMap>(shopWishesKey, (old) => shopWishesNext(old ?? {}, event));
  const listChanged = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.route('wishlist.list') });

  // Rejects when the save fails (the heart is emptied and the error said first), so a caller that
  // goes on with the wish (the picker's tick, the page's sparkle) can stand down.
  const save = (item: ShopItem): Promise<Wish> => {
    const had = read(queryClient)[item.id];
    if (had) return Promise.resolve(had);
    const going = flights(queryClient);
    const waiting = going.get(item.id);
    if (waiting) {
      return waiting.then((wish) => wish ?? Promise.reject(new Error('The wish was let go.')));
    }
    move({ type: 'saving', productId: item.id });
    const filing = api
      .call('shop.wish', { input: { productId: item.id } })
      .then(
        (wish) => {
          move({ type: 'saved', productId: item.id, wish });
          void listChanged();
          toast.show({ message: copy.wished });
          nativeAnalytics.track('shop_wishlisted', { surface });
          return wish;
        },
        (err: unknown) => {
          move({ type: 'dropped', productId: item.id });
          toast.show({ message: inShopWords(err, errorMessage(err)) });
          throw err;
        },
      )
      .finally(() => going.delete(item.id));
    going.set(item.id, filing);
    return filing;
  };

  const remove = (item: ShopItem, wish: Wish): Promise<void> => {
    const going = flights(queryClient);
    move({ type: 'dropped', productId: item.id });
    const leaving = api
      .call('wishlist.delete', { params: { id: wish.id } })
      .then(
        () => {
          void listChanged();
          toast.show({ message: copy.unwished });
          return null;
        },
        (err: unknown) => {
          move({ type: 'kept', productId: item.id, wish });
          toast.show({ message: errorMessage(err) });
          return wish;
        },
      )
      .finally(() => going.delete(item.id));
    going.set(item.id, leaving);
    return leaving.then(() => undefined);
  };

  return {
    // The wish a piece became; undefined while it is not saved, or still being filed.
    wishOf: (productId: string): Wish | undefined => map[productId] ?? undefined,
    // The heart: full from the tap.
    saved: (productId: string): boolean => productId in map,
    save,
    // The heart's tap: save, or let the wish go. A tap while one is on its way does nothing.
    toggle: (item: ShopItem): void => {
      if (flights(queryClient).has(item.id)) return;
      const wish = read(queryClient)[item.id];
      if (wish) void remove(item, wish);
      else void save(item).catch(() => undefined);
    },
  };
}
export type ShopWishes = ReturnType<typeof useShopWishes>;
