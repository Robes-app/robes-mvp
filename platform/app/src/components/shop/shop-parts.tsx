'use client';

import { useApi } from '@robes/api-client/react';
import { SHOP_QUERY_MAX, SHOP_QUERY_MIN, type ShopItem } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { shopLink, shopSend } from '@robes/core/shop';
import { formatPrice } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/web';
import { ErrorText, Skeleton, Text } from '@robes/ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';
import { SheetField } from '@/components/looks/draft-sheets';
import { PromptSend, promptLift } from '@/components/looks/styling-card';
import { CardTile, PickPhoto, PieceToggle } from '@/components/wardrobe/piece-card';
import { errorCopy } from '@/lib/error-copy';
import { useSessionValue } from '@/lib/session-value';
import type { ShopWishStore } from './use-shop-wishes';

const copy = wardrobe.shop;
// The longest link the Shop's box takes when a link goes to link import (ImportLinkInput's).
const LINK_MAX = 2048;

// Where the Shop is asked from: the Wardrobe's tab, or the picker open for a swap or an add.
export type ShopSurface = 'wardrobe' | 'swap' | 'add';

const SHOP_ASKED_KEY = ['shop', 'asked'] as const;
const SHOP_FILL_KEY = ['shop', 'fill'] as const;

// Words handed to the Wardrobe's Shop from another page (a wish's Find this piece): the box opens
// filled with them and not sent. They ride in memory, never the address. Native twin: useShopFill
// in mobile/src/features/shop/ShopParts.tsx.
export const useShopFill = () => useSessionValue<string | null>(SHOP_FILL_KEY, null);

// The Shop's one search (look prompt PRD H; Shop tab design, 2 Dec): the words in the box, what
// she sent, and the catalogue's answer to it. Nothing is asked until she sends. On the Wardrobe
// what she sent is kept for the visit (in the query cache, never the address), so coming back from
// a piece's page shows her results again; the picker starts fresh each time it opens. Native twin:
// useShopSearch in mobile/src/features/shop/ShopParts.tsx.
export function useShopSearch(surface: ShopSurface) {
  const kept = useSessionValue<string | null>(SHOP_ASKED_KEY, null);
  const local = useState<string | null>(null);
  const [asked, setAsked] = surface === 'wardrobe' ? kept : local;
  const [words, setWords] = useState(asked ?? '');
  const results = useApi('shop.search', { input: { q: asked ?? '' } }, { enabled: asked !== null });
  const { track } = useAnalytics().analytics;
  const told = useRef<string | null>(null);
  const items = results.data?.items;
  useEffect(() => {
    if (asked === null || !items || told.current === asked) return;
    told.current = asked;
    track('shop_searched', { surface, results: items.length });
  }, [asked, items, surface, track]);
  const rest = () => {
    told.current = null;
    setAsked(null);
  };
  return {
    surface,
    words,
    asked,
    results,
    // Typing; emptying the box clears the search and brings the resting state back.
    type: (next: string) => {
      setWords(next);
      if (!next.trim() && asked !== null) rest();
    },
    // Words put in the box and not sent ("Shop this piece"): hers to send as they are or refine.
    fill: (next: string) => {
      setWords(next);
      rest();
    },
    // Sends the words given (a starter), else what the box holds.
    search: (given?: string) => {
      const q = (given ?? words).trim();
      if (q.length < SHOP_QUERY_MIN) return;
      setWords(q);
      setAsked(q);
    },
    clear: () => {
      setWords('');
      rest();
    },
  };
}
export type ShopSearch = ReturnType<typeof useShopSearch>;

// The Shop's prompt (Shop, Wardrobe & Wishlist PRD, 2 Dec): the look prompt's own field and send
// (SheetField, PromptSend) in a white card on a hairline, 52 high. Enter or the send searches;
// the send rests dimmed on the search that stands, wakes as she edits and turns while the search
// is out (shopSend); the × beside it empties the box and the results. It lifts on the prompt's
// shadow on the Wardrobe only.
// `swap`: the picker open for a swap asks what to swap the piece for. Native twin: ShopField in
// mobile/src/features/shop/ShopParts.tsx. `onLink`: a pasted product link goes to link import
// instead of the search (link import handoff, 16 Dec 2026), so the box takes a whole link.
export function ShopField({
  shop,
  variant = 'shop',
  onLink,
}: {
  shop: ShopSearch;
  variant?: 'shop' | 'swap';
  onLink?: (url: string) => void;
}) {
  const words = shop.words.trim();
  const send = shopSend({
    words,
    asked: shop.asked,
    searching: shop.asked !== null && shop.results.isFetching,
    min: SHOP_QUERY_MIN,
  });
  const go = () => {
    const link = onLink ? shopLink(shop.words) : null;
    if (link && onLink) {
      shop.clear();
      onLink(link);
    } else if (send.ready) shop.search();
  };
  return (
    <div
      className={`flex min-h-[52px] items-center gap-2 rounded-card border-[0.5px] border-rule-mid bg-surface-raised pr-1.5 pl-4 ${
        shop.surface === 'wardrobe' ? promptLift : ''
      }`}
    >
      <SheetField
        label={variant === 'swap' ? copy.swapLabel : copy.label}
        placeholder={variant === 'swap' ? copy.swapPlaceholder : copy.placeholder}
        value={shop.words}
        onChange={shop.type}
        onSend={go}
        disabled={false}
        autoFocus={false}
        maxLength={onLink ? LINK_MAX : SHOP_QUERY_MAX}
        faintHint
        className="py-3.5"
        testId="shop-field"
      />
      {words ? (
        <button
          type="button"
          aria-label={copy.clear}
          title={copy.clear}
          onClick={shop.clear}
          data-testid="shop-clear"
          className="-mr-2 flex h-11 w-8 shrink-0 items-center justify-center text-ink-faint hover:text-ink focus-visible:outline-[1.5px] focus-visible:outline-focus-ring focus-visible:outline-offset-2"
        >
          <Icon name="close" size={14} />
        </button>
      ) : null}
      <span className="flex size-11 shrink-0 items-center justify-center">
        <PromptSend
          label={send.glyph === 'spin' ? copy.searching : copy.send}
          ready={send.ready}
          words={send.glyph !== 'spark'}
          busy={send.glyph === 'spin'}
          onClick={go}
          testId="shop-send"
        />
      </span>
    </div>
  );
}

// The resting Shop (ShopPrompt artboard): four ways in under "Start with". A tap fills the box
// and searches at once. On the Wardrobe only, never in the picker. Native twin: ShopStarters in
// mobile/src/features/shop/ShopParts.tsx.
export function ShopStarters({ shop }: { shop: ShopSearch }) {
  const { track } = useAnalytics().analytics;
  return (
    <div className="flex flex-col gap-2.5 pt-1">
      <p
        id="shop-starters"
        className="font-medium font-sans text-[10px] text-ink-muted uppercase tracking-[0.24em]"
      >
        {copy.startWith}
      </p>
      {/* biome-ignore lint/a11y/useSemanticElements: a labelled group of buttons, not a form's fieldset. */}
      <div role="group" aria-labelledby="shop-starters" className="flex flex-wrap gap-2">
        {copy.starters.map((starter) => (
          <button
            key={starter}
            type="button"
            onClick={() => {
              track('shop_starter_tapped', {});
              shop.search(starter);
            }}
            data-testid="shop-starter"
            className="relative inline-flex h-8 items-center rounded-pill border border-selected-line bg-surface-raised px-[13px] font-light font-sans text-ink text-xs after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] focus-visible:outline-[1.5px] focus-visible:outline-focus-ring focus-visible:outline-offset-2"
          >
            {starter}
          </button>
        ))}
      </div>
    </div>
  );
}

// The catalogue's picture of a piece, shown from where it stands (Robes keeps no copy) and
// without telling the CDN which page asked.
export function ShopPicture({ item }: { item: Pick<ShopItem, 'image'> }) {
  return item.image ? (
    // biome-ignore lint/performance/noImgElement: a third-party picture, never through our loader.
    <img
      src={item.image}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="aspect-3/4 w-full bg-surface-raised object-contain"
    />
  ) : (
    <span className="flex aspect-3/4 w-full items-center justify-center bg-surface-raised text-ink-faint">
      <Icon name="shop" size={20} />
    </span>
  );
}

// A Shop piece as the one tile (PieceCard artboard, Shop state): its brand, name and price, and
// the heart beside them, outline until she saves it. On the Wardrobe the photo and text open the
// piece's page; in the picker (`pick`) the photo is the pick, with the tick circle, and the heart
// stays the save (note eng1). Native twin: mobile/src/features/shop/ShopParts.tsx.
export function ShopTile({
  item,
  wishes,
  pick,
}: {
  item: ShopItem;
  wishes: ShopWishStore;
  pick?: { on: boolean; onToggle: () => void; onHeart: () => void };
}) {
  const saved = wishes.on(item.id);
  const picture = <ShopPicture item={item} />;
  return (
    <CardTile
      piece={{
        id: item.id,
        label: item.name,
        category: item.category,
        categoryL2: null,
        brand: item.brand,
      }}
      detail={{ text: formatPrice(item.price, item.currency) ?? '' }}
      selected={pick?.on === true}
      {...(pick
        ? {
            onPick: pick.onToggle,
            photo: (
              <PickPhoto
                on={pick.on}
                label={pick.on ? copy.picked(item.name) : copy.pick(item.name)}
                onToggle={pick.onToggle}
                testId={`shop-pick-${item.id}`}
              >
                {picture}
              </PickPhoto>
            ),
          }
        : {
            photo: picture,
            href: `/wardrobe/shop/${encodeURIComponent(item.id)}`,
            openLabel: copy.view(item.name),
          })}
      toggle={
        <PieceToggle
          icon="heart"
          place="tile"
          on={saved}
          label={saved ? copy.unwish(item.name) : copy.wish(item.name)}
          onToggle={pick ? pick.onHeart : () => wishes.toggle(item)}
          testId={`shop-heart-${item.id}`}
        />
      }
    />
  );
}

const SKELETONS = ['a', 'b', 'c', 'd'] as const;

// What stands under the prompt once she has asked (ShopResults artboard): the tiles, two across
// on a phone; one line when nothing was found; the error line when it failed. No count. Nothing
// before a search. Native twin: mobile/src/features/shop/ShopParts.tsx.
export function ShopResults({
  shop,
  children,
}: {
  shop: ShopSearch;
  children: (item: ShopItem) => ReactNode;
}) {
  if (shop.asked === null) return null;
  // The Wardrobe's wider windows take more across; the picker is always a phone's width.
  const grid =
    shop.surface === 'wardrobe'
      ? 'grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3 lg:grid-cols-6'
      : 'grid grid-cols-2 gap-2';
  if (shop.results.isError) return <ErrorText>{errorCopy(shop.results.error)}</ErrorText>;
  const items = shop.results.data?.items;
  if (!items)
    return (
      <div aria-busy className={grid}>
        {SKELETONS.map((slot) => (
          <Skeleton key={slot} className="aspect-3/4" />
        ))}
      </div>
    );
  if (items.length === 0)
    return (
      <Text tone="muted" data-testid="shop-nothing">
        {copy.nothing}
      </Text>
    );
  return (
    <div className="flex flex-col gap-4">
      <ul aria-label={copy.results} className={grid}>
        {items.map((item) => (
          <li key={item.id} className="min-w-0">
            {children(item)}
          </li>
        ))}
      </ul>
    </div>
  );
}
