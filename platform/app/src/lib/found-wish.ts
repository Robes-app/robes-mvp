import type { Wish } from '@robes/contracts';

// A found piece filed to her wishlist from Review piece (Edit look redesign 03b, 1 Dec): Review
// leaves the wish here under the found row's key and goes back; the look takes it as it opens
// again and files the row as that wish (03c). Native twin: features/looks/found-wish.ts.
const waiting = new Map<string, Wish>();

export function handFoundWish(key: string, wish: Wish): void {
  waiting.set(key, wish);
}

export function takeFoundWish(key: string): Wish | null {
  const wish = waiting.get(key) ?? null;
  waiting.delete(key);
  return wish;
}
