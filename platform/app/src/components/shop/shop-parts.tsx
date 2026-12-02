'use client';

import { useApi } from '@robes/api-client/react';
import { SHOP_QUERY_MAX, SHOP_QUERY_MIN, type ShopItem } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { formatPrice } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/web';
import { ErrorText, Skeleton, Text } from '@robes/ui';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';
import { errorCopy } from '@/lib/error-copy';

const copy = wardrobe.shop;
const focus =
  'focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

export const shopMeta = (item: ShopItem): string =>
  copy.meta(formatPrice(item.price, item.currency) ?? '', item.retailer);

// The Shop's one search (look prompt PRD H): what she sent, and the catalogue's answer to it.
// Nothing is asked until she sends, and clearing forgets both. Native twin: useShopSearch in
// mobile/src/features/shop/ShopParts.tsx.
export function useShopSearch(surface: 'wardrobe' | 'picker') {
  const [asked, setAsked] = useState<string | null>(null);
  const results = useApi('shop.search', { input: { q: asked ?? '' } }, { enabled: asked !== null });
  const { track } = useAnalytics().analytics;
  const told = useRef<string | null>(null);
  const items = results.data?.items;
  useEffect(() => {
    if (asked === null || !items || told.current === asked) return;
    told.current = asked;
    track('shop_searched', { surface, results: items.length });
  }, [asked, items, surface, track]);
  return {
    asked,
    search: setAsked,
    clear: () => {
      told.current = null;
      setAsked(null);
    },
    results,
  };
}
export type ShopSearch = ReturnType<typeof useShopSearch>;

// The single line she searches with (H2–H4): no toggles, no filters. The round button sends; once
// a search stands it is the × that clears her words and the results.
export function ShopField({ shop }: { shop: ShopSearch }) {
  const [words, setWords] = useState('');
  const ready = words.trim().length >= SHOP_QUERY_MIN;
  const standing = shop.asked !== null && shop.asked === words.trim();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (standing) {
      setWords('');
      shop.clear();
    } else if (ready) shop.search(words.trim());
  };
  return (
    <form
      onSubmit={submit}
      className="flex min-h-11 items-center gap-2.5 rounded-pill border border-rule-mid bg-surface-raised py-1.5 pr-1.5 pl-4 focus-within:border-ink"
    >
      <label className="flex min-w-0 flex-1 items-center">
        <span className="sr-only">{copy.placeholder}</span>
        <input
          type="search"
          enterKeyHint="search"
          value={words}
          maxLength={SHOP_QUERY_MAX}
          placeholder={copy.placeholder}
          onChange={(e) => setWords(e.target.value)}
          data-testid="shop-field"
          className="min-w-0 flex-1 bg-transparent font-sans text-ink text-sm placeholder:text-ink-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      <button
        type="submit"
        aria-label={standing ? copy.clear : copy.search}
        title={standing ? copy.clear : copy.search}
        aria-disabled={!standing && !ready}
        data-testid="shop-send"
        className={`relative flex size-8 shrink-0 items-center justify-center rounded-pill bg-ink text-bg after:absolute after:-inset-1.5 after:content-[''] ${
          standing || ready ? '' : 'cursor-default opacity-30'
        } ${focus}`}
      >
        <Icon name={standing ? 'close' : 'search'} size={14} />
      </button>
    </form>
  );
}

// The catalogue's picture of a piece, shown from where it stands (Robes keeps no copy) and
// without telling the CDN which page asked.
export function ShopPicture({ item }: { item: ShopItem }) {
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

// What stands under the field (H3, H5, H9): nothing before a search; then how many, how they are
// ordered, and the grid; one line when nothing was found; the error line when it failed.
export function ShopResults({
  shop,
  columns,
  children,
}: {
  shop: ShopSearch;
  // Two across on the Wardrobe, three in the picker (H5); wider windows add more.
  columns: 2 | 3;
  children: (item: ShopItem) => ReactNode;
}) {
  if (shop.asked === null) return null;
  const grid =
    columns === 2
      ? 'grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3 lg:grid-cols-6'
      : 'grid grid-cols-3 gap-x-2.5 gap-y-3';
  if (shop.results.isError) return <ErrorText>{errorCopy(shop.results.error)}</ErrorText>;
  const items = shop.results.data?.items;
  if (!items)
    return (
      <div aria-busy className={grid}>
        <Skeleton className="aspect-3/4" />
        <Skeleton className="aspect-3/4" />
        <Skeleton className="aspect-3/4" />
      </div>
    );
  if (items.length === 0)
    return (
      <Text tone="muted" data-testid="shop-nothing">
        {copy.nothing}
      </Text>
    );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <p className="font-display font-light text-[19px] text-ink-faint italic" aria-live="polite">
          {wardrobe.header.count(items.length)}
        </p>
        <Text size="caption" tone="muted">
          {copy.note}
        </Text>
      </div>
      <ul aria-label={copy.results} className={grid}>
        {items.map((item) => (
          <li key={item.id} className="flex min-w-0 flex-col">
            {children(item)}
          </li>
        ))}
      </ul>
    </div>
  );
}
