import type { Proposal, StylistLook } from '@robes/contracts';

// The pieces to find on the looks not yet sent that will join her wishlist at Send (Annie, 11 Dec):
// shown under her wishlist so Liberty sees them there now, though nothing reaches her account until
// a look carrying one is sent. A wish of hers is already listed, and one piece on two looks is
// listed once (by name and brand).
export const wishKey = (p: Pick<Proposal, 'name' | 'brand'>) =>
  `${p.name.trim().toLowerCase()}|${(p.brand ?? '').trim().toLowerCase()}`;

export function comingWishes(
  looks: readonly Pick<StylistLook, 'proposals' | 'stills' | 'sent'>[],
): { key: string; proposal: Proposal; image: string | null }[] {
  const seen = new Map<string, { key: string; proposal: Proposal; image: string | null }>();
  for (const look of looks) {
    if (look.sent) continue;
    for (const p of look.proposals) {
      if (p.wishlistItemId || p.wishlisted) continue;
      const key = wishKey(p);
      if (seen.has(key)) continue;
      seen.set(key, {
        key,
        proposal: p,
        image: p.picture ?? (p.stillAssetId ? look.stills[p.stillAssetId] : undefined) ?? null,
      });
    }
  }
  return [...seen.values()];
}
