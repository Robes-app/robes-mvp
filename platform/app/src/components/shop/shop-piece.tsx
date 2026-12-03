'use client';

import { queryKeys, useApi } from '@robes/api-client/react';
import type { ShopResults } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { formatPrice } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/web';
import { buttonClasses, ErrorText, Skeleton, Text } from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useAnalytics } from '@/components/analytics-provider';
import { PieceFooter, pieceFooterRoom } from '@/components/wardrobe/piece-footer';
import { PieceHeader } from '@/components/wardrobe/piece-header';
import { errorCopy } from '@/lib/error-copy';
import { ShopPicture } from './shop-parts';
import { useShopWishes } from './use-shop-wishes';

const copy = wardrobe.shop;
const BACK = '/wardrobe/shop';

// A Shop piece's page (ShopPiece artboard, 2 Dec): the piece's bar with its heart, the catalogue's
// picture whole on white, "DRESSES · MAX MARA" and today's price, and in the footer the ink
// Shop at {retailer} ↗, a real link to the shop's page, beside the sparkle. The piece is read
// again by its id, so nothing rides in the address but that. Saving it (the heart) makes this her
// wish's page, in this page's place, so back still leads to her results; the sparkle saves it and
// opens that wish with its style box up — a styled wish is one already on her wishlist. A piece
// the Shop no longer holds says so. Native twin: mobile/src/features/shop/ShopPiece.tsx.
export function ShopPiece({ id }: { id: string }) {
  const router = useRouter();
  const wishes = useShopWishes('wardrobe');
  const { track } = useAnalytics().analytics;
  const queryClient = useQueryClient();
  const query = useApi(
    'shop.product',
    { params: { id } },
    {
      // Gone is an answer, not a failure to try again.
      retry: (failures, err) => err.code !== 'not_found' && failures < 2,
      // Opened from her results, the piece is already in hand: the page shows it at once and asks
      // the catalogue nothing. A link straight to the page reads it by id.
      initialData: () =>
        queryClient
          .getQueriesData<ShopResults>({ queryKey: queryKeys.route('shop.search') })
          .flatMap(([, found]) => found?.items ?? [])
          .find((item) => item.id === id),
      staleTime: 5 * 60_000,
    },
  );
  if (query.isError) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <PieceHeader title="" back={BACK} backLabel={copy.back} />
        {query.error.code === 'not_found' ? (
          <Text tone="muted" data-testid="shop-gone">
            {copy.gone}
          </Text>
        ) : (
          <ErrorText>{errorCopy(query.error)}</ErrorText>
        )}
      </div>
    );
  }
  const item = query.data;
  if (!item) {
    return (
      <div aria-busy className="mx-auto flex w-full max-w-xl flex-col gap-6">
        <Skeleton className="aspect-[4/5]" />
        <Skeleton shape="text" className="h-4 w-1/3" />
        <Skeleton shape="text" className="h-7 w-1/4" />
      </div>
    );
  }
  const saved = wishes.on(item.id);
  // Her wish's page takes this one's place; a failed save has already said so and stays here.
  const toWish = () =>
    wishes.save(item).then(
      (wish) => router.replace(`/wardrobe/wishlist/${wish.id}`),
      () => undefined,
    );
  const whole = copy.eyebrow(item.category, item.brand);
  const category = copy.eyebrow(item.category, null);
  return (
    <div className={`mx-auto flex w-full max-w-xl flex-col ${pieceFooterRoom}`}>
      <PieceHeader title={item.name} back={BACK} backLabel={copy.back} />
      <article className="flex flex-col gap-5" data-testid="shop-piece">
        <div className="-mx-5 bg-surface-raised p-10 md:mx-0 md:rounded-soft md:border md:border-hairline">
          <ShopPicture item={item} />
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="font-sans text-[10px] text-ink-faint uppercase tracking-[0.22em]">
            {category}
            <span className="text-accent-warm">{whole.slice(category.length)}</span>
          </p>
          <p className="font-display text-[22px] text-ink leading-[1.1]">
            {formatPrice(item.price, item.currency)}
          </p>
          <p className="font-sans text-[10px] text-ink-faint leading-[1.4]">{copy.note}</p>
        </div>
      </article>
      <PieceFooter
        beside={
          // Styled only once it is on her wishlist (Annie, 2 Dec): the disc here saves it.
          <button
            type="button"
            aria-pressed={saved}
            aria-label={saved ? copy.unwish(item.name) : copy.wish(item.name)}
            title={saved ? copy.unwish(item.name) : copy.wish(item.name)}
            // Saved from her results already: the heart lets it go, here as on its tile.
            onClick={() => (saved ? wishes.toggle(item) : void toWish())}
            data-testid="shop-piece-save"
            className={`flex size-[52px] shrink-0 items-center justify-center rounded-pill border-[0.5px] border-rule-mid bg-surface-raised shadow-float focus-visible:outline-[1.5px] focus-visible:outline-focus-ring focus-visible:outline-offset-2 ${
              saved ? 'text-accent-warm' : 'text-ink'
            }`}
          >
            <Icon name="heart" size={20} filled={saved} />
          </button>
        }
      >
        <ShopLink
          url={item.url}
          retailer={item.retailer}
          onOpen={() => track('shop_opened', { from: 'shop' })}
          testId="shop-piece-link"
        />
      </PieceFooter>
    </div>
  );
}

// A piece page's ink button out to the shop's own page, in a new tab, telling the shop nothing
// about the page she came from. The Shop piece's and the wish's (wish-detail.tsx).
export function ShopLink({
  url,
  retailer,
  onOpen,
  testId,
}: {
  url: string;
  retailer: string | null;
  onOpen: () => void;
  testId: string;
}) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
      onClick={onOpen}
      data-testid={testId}
      className={buttonClasses({ variant: 'primary', block: true })}
    >
      {retailer ? copy.shopAt(retailer) : wardrobe.piece.openShop}
      <Icon name="external" size={12} />
    </a>
  );
}
