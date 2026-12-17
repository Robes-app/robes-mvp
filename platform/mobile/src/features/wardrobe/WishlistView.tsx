import type { Wish } from '@robes/contracts';
import { wardrobe as copy, ui } from '@robes/copy';
import { shade } from '@robes/core/colour';
import { countByCategory, formatPrice, matchesSearch, rankCategories } from '@robes/core/wardrobe';
import { Button, EmptyState, Text } from '@robes/ui-native';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { TabSticky, useTabScroll, useTabTop } from '@/components/TabScreen';
import { FilterRow } from '@/features/filters/FilterRow';
import { useWardrobeFilters } from '@/features/filters/use-wardrobe-filters';
import { errorMessage } from '@/lib/errors';
import { usePullRefresh } from '@/lib/pull-refresh';
import { AddPiecesSheet } from './add/AddPiecesSheet';
import { useWardrobeLayout } from './layout';
import { CardRow, CardTile, HeartButton, type RowMeta, TileToggle, wishDetail } from './PieceCard';
import { SearchRow } from './WardrobeHeader';
import { WardrobeFilterSheet } from './WardrobeView';
import { useRemoveWish, useWishes } from './wishlist';

// A wish's row says its price (or that it isn't hers yet) at the right.
function wishMeta(wish: Wish): RowMeta {
  const price = formatPrice(wish.price, wish.currency);
  return price ? { text: price, label: price } : { label: copy.card.notYours(null) };
}

// A wish under the wardrobe's filters, here on the phone: the list is small and whole. A wish
// carries no seasons or wear-for yet, so those sections leave it be (plan PR 3 note).
function wishMatches(
  wish: Wish,
  f: {
    category: string | null;
    families: readonly string[];
    brand: string | null;
    query: string;
  },
): boolean {
  if (f.category && wish.category !== f.category) return false;
  // Her search, as the Wardrobe's: the words anywhere in the name, the brand (or shop) or category.
  if (!matchesSearch(wish, f.query)) return false;
  if (f.families.length) {
    const family = shade(wish.colourShade)?.family;
    if (!family || !f.families.includes(family)) return false;
  }
  if (f.brand && (wish.brand ?? wish.sourceLabel ?? '').toLowerCase() !== f.brand.toLowerCase())
    return false;
  return true;
}

// Wardrobe › Wishlist (Front Door PRD rev 3 §7.2; Piece card design, 2 Dec): the same tabs, filter
// row and tiles as Owned, two across; a wish shows its price, and the full rose heart beside it
// lets it go, behind Undo. The list view keeps the swipe to remove. Web twin: app/src/components/wardrobe/wishlist.tsx.
export function WishlistView({ onEmpty }: { onEmpty?: (empty: boolean) => void } = {}) {
  const router = useRouter();
  const tabScroll = useTabScroll();
  const top = useTabTop();
  // The empty wishlist's door: the Add pieces sheet (PRD rev 3 §7.4) on the wishlist.
  const [adding, setAdding] = useState(false);
  const { wishes, isPending, isError, error, refetch, fetchNextPage, hasNextPage } = useWishes();
  const pull = usePullRefresh(refetch);
  const empty = !isPending && !isError && wishes.length === 0;
  // The Wardrobe's + steps aside while the empty state's own button adds.
  useEffect(() => onEmpty?.(empty), [empty, onEmpty]);
  const remove = useRemoveWish();
  const [layout, setLayout] = useWardrobeLayout();
  const filters = useWardrobeFilters();
  const [sheet, setSheet] = useState(false);
  const sheetMatched = useMemo(
    () => wishes.filter((w) => wishMatches(w, { ...filters.state, category: null })),
    [wishes, filters.state],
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
      [
        ...new Set(
          wishes.flatMap((w) => ((w.brand ?? w.sourceLabel) ? [w.brand ?? w.sourceLabel] : [])),
        ),
      ]
        .filter((b): b is string => !!b)
        .sort((a, b) => a.localeCompare(b, 'en-GB')),
    [wishes],
  );
  if (isError) {
    return (
      <View style={{ paddingTop: top }}>
        <EmptyState
          title={errorMessage(error)}
          action={{ label: ui.retry, onPress: () => void refetch() }}
        />
      </View>
    );
  }
  const grid = layout === 'grid';
  return (
    <View className="flex-1">
      {/* Pinned with the tabs in the glass chrome; the count scrolls with the wishes (3b). */}
      {wishes.length > 0 ? (
        <TabSticky className="px-5 pt-3">
          <FilterRow
            sheetCount={filters.sheetCount}
            onOpenSheet={() => setSheet(true)}
            seasons={[]}
            onRemoveSeason={() => undefined}
            quick={categories}
            active={filters.state.category ? [filters.state.category] : []}
            onToggle={filters.setCategory}
            allCount={sheetMatched.length}
            onAll={() => filters.setCategory(null)}
            testID="wishlist-filter-row"
          />
        </TabSticky>
      ) : null}
      <FlatList
        {...tabScroll}
        testID="wishlist"
        key={layout}
        data={visible}
        keyExtractor={(w) => w.id}
        numColumns={grid ? 2 : 1}
        contentContainerClassName={grid ? 'px-4 pb-8' : 'gap-[3px] px-5 pb-8'}
        keyboardShouldPersistTaps="handled"
        onEndReachedThreshold={0.5}
        onEndReached={() => (hasNextPage ? void fetchNextPage() : undefined)}
        refreshControl={<RefreshControl {...pull} />}
        renderItem={({ item }) =>
          grid ? (
            <CardTile
              piece={item}
              detail={wishDetail(item)}
              onOpen={() => router.push({ pathname: '/wish/[id]', params: { id: item.id } })}
              toggle={
                <TileToggle
                  icon="heart"
                  on
                  label={copy.wishlist.unwish(item.label)}
                  onPress={() => remove.mutate({ params: { id: item.id } })}
                />
              }
            />
          ) : (
            // The shared piece row (canvas 3b): the price, then the rose heart that lets it go.
            <CardRow
              piece={item}
              maker={item.brand ?? item.sourceLabel ?? ''}
              meta={wishMeta(item)}
              action={
                <HeartButton
                  label={copy.wishlist.unwish(item.label)}
                  onPress={() => remove.mutate({ params: { id: item.id } })}
                />
              }
              onOpen={() => router.push({ pathname: '/wish/[id]', params: { id: item.id } })}
              swipe={{
                label: copy.wishlist.remove(item.label),
                onRemove: () => remove.mutate({ params: { id: item.id } }),
              }}
            />
          )
        }
        ListHeaderComponent={
          wishes.length > 0 ? (
            <SearchRow
              placeholder={copy.search.wishlist}
              value={filters.state.query}
              onChange={filters.setQuery}
              layout={layout}
              onLayout={setLayout}
              testID="wishlist-search"
            />
          ) : undefined
        }
        ListEmptyComponent={
          isPending ? undefined : wishes.length === 0 ? (
            <EmptyState
              icon="heart"
              title={copy.wishlistEmpty.title}
              body={copy.wishlistEmpty.body}
              action={{
                label: `+ ${copy.empty.action}`,
                variant: 'primary',
                onPress: () => setAdding(true),
              }}
            />
          ) : (
            <View className="items-start gap-3 py-6">
              <Text tone="muted">{copy.filter.wishNothing}</Text>
              <Button variant="quiet" onPress={filters.clear}>
                {copy.filter.showEverything}
              </Button>
            </View>
          )
        }
      />
      <AddPiecesSheet open={adding} onClose={() => setAdding(false)} to="wishlist" />
      <WardrobeFilterSheet
        open={sheet}
        onClose={() => setSheet(false)}
        filters={filters}
        brands={brands}
        wearChoices={[]}
        count={visible.length}
      />
    </View>
  );
}
