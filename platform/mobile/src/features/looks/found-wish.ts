import type { Wish } from '@robes/contracts';

// A found piece filed to her wishlist from Review piece (Edit look redesign 03b, 1 Dec): Review
// leaves the wish here under the found row's key and goes back; the look takes it as it comes
// back into view and files the row as that wish (03c). Its own module so Review needs none of the
// look's imports. Web twin: app/src/lib/found-wish.ts.
const waiting = new Map<string, Wish>();

export function handFoundWish(key: string, wish: Wish): void {
  waiting.set(key, wish);
}

export function takeFoundWish(key: string): Wish | null {
  const wish = waiting.get(key) ?? null;
  waiting.delete(key);
  return wish;
}
