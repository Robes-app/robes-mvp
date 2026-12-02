'use client';

import { WardrobeHeader } from '@/components/wardrobe/wardrobe-header';
import { ShopField, ShopResults, ShopStarters, ShopTile, useShopSearch } from './shop-parts';
import { useShopWishes } from './use-shop-wishes';

// Wardrobe › Shop (look prompt PRD H1–H6; Shop tab design, 2 Dec): the prompt, the four starters
// while it rests, then the pieces two across. A tile opens the piece's page (ShopPiece); its heart
// saves it to her wishlist, or lets it go, through the one store. Native twin:
// mobile/src/features/shop/ShopView.tsx.
export function Shop() {
  const shop = useShopSearch('wardrobe');
  const wishes = useShopWishes('wardrobe');
  return (
    <div className="flex flex-col gap-4">
      {/* The band holds only the tabs: the prompt stands in the page (PRD, Resting). */}
      <WardrobeHeader current="/wardrobe/shop" />
      <ShopField shop={shop} />
      {shop.asked === null ? (
        <ShopStarters shop={shop} />
      ) : (
        <ShopResults shop={shop}>{(item) => <ShopTile item={item} wishes={wishes} />}</ShopResults>
      )}
    </div>
  );
}
