'use client';

import { useApiAll } from '@robes/api-client/react';
import type { Wish } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { shade } from '@robes/core/colour';
import { countByCategory, formatPrice, rankCategories } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/web';
import { Button, CardSkeleton, EmptyState, ErrorText, Text } from '@robes/ui';
import { useMemo, useState } from 'react';
import { FilterRow } from '@/components/filters/filter-row';
import { useWardrobeFilters } from '@/components/filters/use-wardrobe-filters';
import { errorCopy } from '@/lib/error-copy';
import { wishDetail } from '@/lib/wardrobe';
import { AddPiecesSheet, useAddPiecesOpen } from './add/add-pieces-sheet';
import { CardRow, CardTile, HeartButton, PieceToggle, type RowMeta } from './piece-card';
import { WardrobeFilterSheet } from './piece-grid';
import { PieceImage } from './piece-image';
import { useWardrobeLayout } from './use-layout';
import { useRemoveWish } from './use-remove-wish';
import { AddCircle, CountRow, WardrobeHeader } from './wardrobe-header';

const copy = wardrobe.wishlist;

// A wish's row says its price (or that it isn't hers yet) at the right. Native twin: wishMeta in
// WishlistView.tsx.
function wishMeta(wish: Wish): RowMeta {
  const price = formatPrice(wish.price, wish.currency);
  return price ? { text: price, label: price } : { label: wardrobe.card.notYours(null) };
}

// A wish under the wardrobe's filters, here in the browser: the list is small and whole. A wish
// carries no seasons or wear-for yet, so those sections leave it be (plan PR 3 note).
function wishMatches(
  wish: Wish,
  f: { category: string | null; families: readonly string[]; brand: string | null },
): boolean {
  if (f.category && wish.category !== f.category) return false;
  if (f.families.length) {
    const family = shade(wish.colourShade)?.family;
    if (!family || !f.families.includes(family)) return false;
  }
  if (f.brand && (wish.brand ?? wish.sourceLabel ?? '').toLowerCase() !== f.brand.toLowerCase())
    return false;
  return true;
}

// Wardrobe › Wishlist (Front Door PRD rev 3 §7.2; Shop tab design, 2 Dec): the same tabs, filter
// row and tiles as Owned, two across on a phone; a wish shows its price, and the filled rose heart
// beside it lets the wish go, behind Undo. Native twin: WishlistView.tsx.
export function Wishlist() {
  const list = useApiAll('wishlist.list', { input: { limit: 100 } });
  const [layout, setLayout] = useWardrobeLayout();
  const filters = useWardrobeFilters();
  const [sheet, setSheet] = useState(false);
  // The + files a wish: the Add pieces sheet (PRD rev 3 §7.4) opens on the wishlist.
  const [adding, setAdding] = useAddPiecesOpen();

  const remove = useRemoveWish();

  const items = list.data?.items ?? [];
  const sheetMatched = useMemo(
    () => items.filter((w) => wishMatches(w, { ...filters.state, category: null })),
    [items, filters.state],
  );
  const visible = useMemo(
    () => sheetMatched.filter((w) => wishMatches(w, filters.state)),
    [sheetMatched, filters.state],
  );
  const categories = useMemo(() => {
    const counts = countByCategory(sheetMatched);
    return rankCategories(counts).map((c) => ({
      value: c,
      label: c,
      count: counts.find((x) => x.category === c)?.count ?? 0,
    }));
  }, [sheetMatched]);
  // A wish's retailer counts as its brand (PRD §7.1a).
  const brands = useMemo(
    () =>
      [...new Set(items.map((w) => w.brand ?? w.sourceLabel))]
        .filter((b): b is string => !!b)
        .sort((a, b) => a.localeCompare(b, 'en-GB')),
    [items],
  );
  const list_ = layout === 'list';

  return (
    <div className="flex flex-col gap-5">
      <WardrobeHeader
        current="/wardrobe/wishlist"
        add={
          // The empty state's own button adds while the wishlist is empty (Annie, 16 Dec).
          list.data && items.length === 0 ? undefined : (
            <AddCircle
              filled
              onClick={() => setAdding(true)}
              expanded={adding}
              label={wardrobe.header.savePiece}
            />
          )
        }
      >
        {items.length > 0 ? (
          <FilterRow
            label={wardrobe.header.categories}
            sheetCount={filters.sheetCount}
            onOpenSheet={() => setSheet(true)}
            seasons={[]}
            onRemoveSeason={() => undefined}
            quick={categories}
            active={filters.state.category ? [filters.state.category] : []}
            onToggle={filters.setCategory}
            allCount={sheetMatched.length}
            onAll={() => filters.setCategory(null)}
          />
        ) : null}
      </WardrobeHeader>
      {items.length > 0 ? (
        <CountRow
          count={wardrobe.header.wishCount(visible.length)}
          layout={layout}
          onLayout={setLayout}
        />
      ) : null}
      {list.isError ? (
        <ErrorText>{errorCopy(list.error)}</ErrorText>
      ) : !list.data || !layout ? (
        <div aria-busy className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={
            <span className="flex size-16 items-center justify-center rounded-pill bg-surface-raised text-ink">
              <Icon name="heart" size={22} />
            </span>
          }
          title={wardrobe.wishlistEmpty.title}
          body={wardrobe.wishlistEmpty.body}
          action={
            <Button variant="primary" onClick={() => setAdding(true)}>
              + {wardrobe.empty.action}
            </Button>
          }
        />
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-start gap-3 py-6">
          <Text tone="muted">{wardrobe.filter.wishNothing}</Text>
          <Button variant="quiet" onClick={filters.clear}>
            {wardrobe.filter.showEverything}
          </Button>
        </div>
      ) : (
        <ul
          aria-label={wardrobe.segments.wishlist}
          className={
            list_
              ? 'grid grid-cols-1 gap-[3px] md:grid-cols-[repeat(auto-fill,minmax(360px,1fr))] md:gap-x-3.5'
              : 'grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3 lg:grid-cols-6'
          }
        >
          {visible.map((wish) => (
            <li key={wish.id}>
              {list_ ? (
                // The shared piece row (canvas 3b): the price, then the rose heart that lets it go.
                <CardRow
                  piece={wish}
                  href={`/wardrobe/wishlist/${wish.id}`}
                  thumb={<PieceImage piece={wish} sizes="52px" />}
                  maker={wish.brand ?? wish.sourceLabel ?? ''}
                  meta={wishMeta(wish)}
                  action={
                    <HeartButton
                      label={copy.unwish(wish.label)}
                      onClick={() => remove.mutate({ params: { id: wish.id } })}
                    />
                  }
                  swipe={{
                    label: copy.remove(wish.label),
                    onRemove: () => remove.mutate({ params: { id: wish.id } }),
                  }}
                />
              ) : (
                <CardTile
                  piece={wish}
                  href={`/wardrobe/wishlist/${wish.id}`}
                  detail={wishDetail(wish)}
                  photo={
                    <PieceImage
                      piece={wish}
                      mat
                      sizes="(min-width: 1024px) 16vw, (min-width: 768px) 25vw, 50vw"
                    />
                  }
                  toggle={
                    <PieceToggle
                      icon="heart"
                      on
                      place="tile"
                      label={copy.unwish(wish.label)}
                      onToggle={() => remove.mutate({ params: { id: wish.id } })}
                    />
                  }
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <WardrobeFilterSheet
        open={sheet}
        onClose={() => setSheet(false)}
        filters={filters}
        brands={brands}
        wearChoices={[]}
        count={visible.length}
      />
      <AddPiecesSheet open={adding} onClose={() => setAdding(false)} to="wishlist" />
    </div>
  );
}
