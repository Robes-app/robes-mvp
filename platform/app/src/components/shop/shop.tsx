'use client';

import { queryKeys, useApiMutation } from '@robes/api-client/react';
import type { ShopItem } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { Icon } from '@robes/icons/web';
import { useToast } from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';
import { CardTile } from '@/components/wardrobe/piece-card';
import { WardrobeHeader } from '@/components/wardrobe/wardrobe-header';
import { errorCopy } from '@/lib/error-copy';
import { ShopField, ShopPicture, ShopResults, shopMeta, useShopSearch } from './shop-parts';

const copy = wardrobe.shop;
const focus =
  'focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

// Wardrobe › Shop (look prompt PRD H1–H6, designs D3, D4): the search line, then the pieces two
// across. A tile opens the shop's own page; its heart files the piece to her wishlist and says
// so. Native twin: mobile/src/features/shop/ShopView.tsx.
export function Shop() {
  const shop = useShopSearch('wardrobe');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { track } = useAnalytics().analytics;
  // The pieces hearted from this search; the wishlist itself is the record.
  const [wished, setWished] = useState<readonly string[]>([]);
  const wish = useApiMutation('shop.wish', {
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.route('wishlist.list') });
      toast({ message: copy.wished(saved.label) });
      track('shop_wishlisted', { surface: 'wardrobe' });
    },
    onError: (err, args) => {
      setWished((w) => w.filter((id) => id !== args.input.productId));
      toast({ message: errorCopy(err) });
    },
  });
  const heart = (item: ShopItem) => {
    if (wished.includes(item.id)) return;
    setWished((w) => [...w, item.id]);
    wish.mutate({ input: { productId: item.id } });
  };
  return (
    <div className="flex flex-col gap-5">
      <WardrobeHeader current="/wardrobe/shop">
        <ShopField shop={shop} />
      </WardrobeHeader>
      <ShopResults shop={shop} columns={2}>
        {(item) => {
          const on = wished.includes(item.id);
          return (
            <CardTile
              piece={{
                id: item.id,
                label: item.name,
                category: item.category,
                categoryL2: null,
                brand: item.brand,
              }}
              status={{ text: shopMeta(item), warm: false }}
              compact
              photo={
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={copy.open(item.name, item.retailer)}
                  onClick={() => track('shop_opened', { from: 'shop' })}
                  className={`block ${focus}`}
                >
                  <ShopPicture item={item} />
                </a>
              }
              onImage={
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={on ? copy.wishedAlready(item.name) : copy.wish(item.name)}
                  title={on ? copy.wishedAlready(item.name) : copy.wish(item.name)}
                  onClick={() => heart(item)}
                  data-testid={`shop-heart-${item.id}`}
                  className={`relative z-10 inline-flex size-7 items-center justify-center rounded-pill bg-surface-raised/90 after:absolute after:-inset-2 hover:bg-surface ${
                    on ? 'text-accent-warm' : 'text-ink'
                  } ${focus}`}
                >
                  <Icon name="heart" size={14} filled={on} />
                </button>
              }
            />
          );
        }}
      </ShopResults>
    </div>
  );
}
