import type { Wish } from '@robes/contracts';

// Which Shop pieces she has saved this visit, by the catalogue's id: the wish each one became,
// and the ones a save or a removal is still in flight for. One value in the react-query cache
// (`SHOP_WISHES_KEY`), so the Shop tab, a Shop piece's page and the picker agree. The moves are
// here, pure; `useShopWishes` (components/shop/use-shop-wishes.ts) makes the calls.
// Native twin: mobile/src/features/shop/shop-wishes.ts.
export interface ShopWishes {
  saved: Readonly<Record<string, Wish>>;
  busy: Readonly<Record<string, 'saving' | 'removing'>>;
}

export const SHOP_WISHES_KEY = ['shop', 'wishes'] as const;
export const NO_SHOP_WISHES: ShopWishes = { saved: {}, busy: {} };

export type ShopWishMove =
  // The heart was tapped on a piece not saved: it fills at once.
  | { type: 'saving'; productId: string }
  | { type: 'saved'; productId: string; wish: Wish }
  // The save failed: the heart empties again.
  | { type: 'unsaved'; productId: string }
  // The heart was tapped on a saved piece: it empties at once.
  | { type: 'removing'; productId: string }
  | { type: 'removed'; productId: string }
  // The removal failed: the wish stands, and so does the heart.
  | { type: 'kept'; productId: string };

const without = <T>(map: Readonly<Record<string, T>>, key: string): Record<string, T> => {
  const { [key]: _gone, ...rest } = map;
  return rest;
};

export function shopWishesNext(state: ShopWishes, move: ShopWishMove): ShopWishes {
  const id = move.productId;
  switch (move.type) {
    case 'saving':
      return state.saved[id] || state.busy[id]
        ? state
        : { ...state, busy: { ...state.busy, [id]: 'saving' } };
    case 'saved':
      return { saved: { ...state.saved, [id]: move.wish }, busy: without(state.busy, id) };
    case 'unsaved':
      return state.busy[id] === 'saving' ? { ...state, busy: without(state.busy, id) } : state;
    case 'removing':
      return state.saved[id] && !state.busy[id]
        ? { ...state, busy: { ...state.busy, [id]: 'removing' } }
        : state;
    case 'removed':
      return { saved: without(state.saved, id), busy: without(state.busy, id) };
    case 'kept':
      return state.busy[id] === 'removing' ? { ...state, busy: without(state.busy, id) } : state;
  }
}

// The heart reads filled while a save is in flight and empty while a removal is.
export const shopHeartOn = (state: ShopWishes, productId: string): boolean =>
  state.busy[productId] === 'saving' ||
  (state.saved[productId] !== undefined && state.busy[productId] !== 'removing');

// The wish a piece became, once filed and while it stands.
export const shopWishOf = (state: ShopWishes, productId: string): Wish | undefined =>
  state.busy[productId] === 'removing' ? undefined : state.saved[productId];

// What a tap on the heart does now; nothing while a call for that piece is in flight, so a double
// tap never files twice.
export function shopHeartTap(state: ShopWishes, productId: string): 'save' | 'remove' | null {
  if (state.busy[productId]) return null;
  return state.saved[productId] ? 'remove' : 'save';
}

// A wish let go somewhere else (its own page, the Wishlist): the Shop forgets it too, so its heart
// empties and a later tap files it afresh.
export const withoutWish =
  (wishId: string) =>
  (state: ShopWishes | undefined): ShopWishes | undefined =>
    state && {
      ...state,
      saved: Object.fromEntries(Object.entries(state.saved).filter(([, w]) => w.id !== wishId)),
    };
