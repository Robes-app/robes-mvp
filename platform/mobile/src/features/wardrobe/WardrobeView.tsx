import { useApi } from '@robes/api-client/react';
import type { Piece } from '@robes/contracts';
import { wardrobe as copy, filters as filterCopy, ui } from '@robes/copy';
import { SEASON_OPTIONS, type SeasonOption } from '@robes/core/filters';
import { matchesSearch, rankCategories } from '@robes/core/wardrobe';
import { Button, CardSkeleton, EmptyState, PrimaryScope, Text } from '@robes/ui-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { PieceExamples } from '@/components/FirstRunArt';
import { TabScreen, TabSticky, useTabScroll, useTabTop } from '@/components/TabScreen';
import { BrandSelect } from '@/features/filters/BrandSelect';
import { FilterRow } from '@/features/filters/FilterRow';
import { FilterSheet } from '@/features/filters/FilterSheet';
import { SwatchGrid } from '@/features/filters/SwatchGrid';
import { useWardrobeFilters, type WardrobeFilters } from '@/features/filters/use-wardrobe-filters';
import { ShopView } from '@/features/shop/ShopView';
import { nativeAnalytics } from '@/lib/analytics';
import { errorMessage } from '@/lib/errors';
import { useFeatures } from '@/lib/features';
import { usePullRefresh } from '@/lib/pull-refresh';
import { AddPiecesSheet } from './add/AddPiecesSheet';
import { DeletePieceDialog } from './DeletePieceDialog';
import { useWardrobeLayout } from './layout';
import {
  CardRow,
  type CardStatus,
  HeldTile,
  PieceStar,
  pieceDetail,
  type RowMeta,
  Status,
} from './PieceCard';
import { useDeletePiece, usePieces } from './pieces';
import { useReread } from './reread';
import { WardrobeBox } from './WardrobeBox';
import { HeaderRow, SearchRow, type Segment } from './WardrobeHeader';
import { WishlistView } from './WishlistView';

const SEGMENTS: readonly Segment[] = ['pieces', 'wishlist', 'shop'];

// A piece's row says its wears behind the calendar, or "New" before the first (PRD rev 3 §7.2).
function pieceMeta(piece: Piece): RowMeta | null {
  if (piece.status !== 'ready') return null;
  return piece.wearCount > 0
    ? { icon: 'calendar', text: String(piece.wearCount), label: copy.card.worn(piece.wearCount) }
    : { text: copy.card.new, label: copy.card.neverWorn };
}

// A row's line while its piece is not ready yet.
function pieceStatus(piece: Piece): CardStatus {
  if (piece.status === 'reading') return { text: copy.reading };
  return { text: copy.noPieceFound, error: true };
}

// The wardrobe's filter sheet (Front Door PRD rev 3 §7.1a): SEASON and WEAR IT FOR as pills with
// no counts, COLOUR as the swatch grid, BRAND as the select. Filters apply live; the one button
// reads what they leave. Web twin: WardrobeFilterSheet in app/src/components/wardrobe/piece-grid.tsx.
export function WardrobeFilterSheet({
  open,
  onClose,
  filters,
  brands,
  wearChoices,
  count,
}: {
  open: boolean;
  onClose: () => void;
  filters: WardrobeFilters;
  brands: readonly string[];
  wearChoices: readonly string[];
  count: number | null;
}) {
  return (
    <FilterSheet
      open={open}
      onClose={onClose}
      sections={[
        {
          key: 'season',
          title: filterCopy.season,
          counts: false,
          options: SEASON_OPTIONS.map((value) => ({
            value,
            label: filterCopy.seasons[value],
            count: 0,
          })),
          selected: filters.state.seasons,
          onToggle: (v) => filters.toggleSeason(v as SeasonOption),
        },
        // Only the tags on her pieces (tags cleanup, 26 Nov): none, no section.
        ...(wearChoices.length
          ? [
              {
                key: 'wear',
                title: filterCopy.wearFor,
                counts: false,
                options: wearChoices.map((value) => ({ value, label: value, count: 0 })),
                selected: filters.state.wearFor,
                onToggle: filters.toggleWear,
              },
            ]
          : []),
        {
          key: 'colour',
          title: copy.filter.colour,
          custom: <SwatchGrid selected={filters.state.families} onToggle={filters.toggleFamily} />,
        },
        ...(brands.length
          ? [
              {
                key: 'brand',
                title: copy.filter.brand,
                custom: (
                  <BrandSelect
                    brands={brands}
                    value={filters.state.brand}
                    onChange={filters.setBrand}
                  />
                ),
              },
            ]
          : []),
      ]}
      onClear={filters.clearSheet}
      clearable={filters.sheetCount > 0}
      cta={filterCopy.showPieces(count ?? 0)}
      ctaDisabled={count === 0}
      testID="wardrobe-filter-sheet"
    />
  );
}

function Pieces({ onAdd, onEmpty }: { onAdd: () => void; onEmpty: (empty: boolean) => void }) {
  const tabScroll = useTabScroll();
  const top = useTabTop();
  const router = useRouter();
  const reread = useReread();
  const [layout, setLayout] = useWardrobeLayout();
  const filters = useWardrobeFilters();
  const [sheet, setSheet] = useState(false);
  // The chips count under the sheet's filters (the category itself set aside); the last answer
  // stands while the next loads, so the sheet's brand list never blinks away between picks.
  const summary = useApi(
    'wardrobe.summary',
    { input: filters.sheetInput },
    { placeholderData: (prev) => prev },
  );
  const { pieces, total, isPending, isError, error, refetch, fetchNextPage, hasNextPage } =
    usePieces(filters.input);
  const pull = usePullRefresh(refetch);
  // Her search narrows the pieces held here at once, as she types; the server's answer (`q`, sent
  // once she pauses) brings in any beyond the loaded pages.
  const shown = useMemo(
    () => pieces.filter((p) => matchesSearch(p, filters.state.query)),
    [pieces, filters.state.query],
  );
  const remove = useDeletePiece();
  // The row's swipe asks first, as the piece page does (R14).
  const [asking, setAsking] = useState<string | null>(null);
  // Every way in starts on the Add pieces sheet (Front Door PRD rev 3 §7.4), the Wardrobe's.
  const addPieces = onAdd;
  const owned = summary.data?.total ?? null;
  const empty =
    !isPending &&
    !isError &&
    (owned === 0 || (pieces.length === 0 && !filters.active && owned === null));
  // The header's + steps aside while the empty state's own button adds.
  useEffect(() => onEmpty(empty), [empty, onEmpty]);
  // "Other" isn't a place to browse to; its pieces stay under All (beta's sheet).
  const categories = useMemo(
    () =>
      rankCategories(summary.data?.categories ?? [])
        .filter((c) => c !== 'Other')
        .map((c) => ({
          value: c,
          label: c,
          count: summary.data?.categories.find((x) => x.category === c)?.count ?? 0,
        })),
    [summary.data],
  );
  const allCount = summary.data?.categories.reduce((n, c) => n + c.count, 0) ?? 0;

  if (isPending) {
    return (
      <View
        className="flex-row gap-3 px-5 pt-5"
        style={{ marginTop: top }}
        accessibilityLabel={copy.title}
        accessibilityState={{ busy: true }}
      >
        <CardSkeleton className="flex-1" />
        <CardSkeleton className="flex-1" />
      </View>
    );
  }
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
  if (empty) {
    return (
      <PrimaryScope>
        {/* Scrolls: the pieces push its button below the fold on a smaller phone (Annie, 18 Dec). */}
        <ScrollView
          {...tabScroll}
          testID="wardrobe-empty-scroll"
          contentContainerStyle={{ paddingTop: top }}
          contentContainerClassName="gap-8 px-5 pt-3 pb-6"
        >
          {/* The box leads even at none, above the empty state (Annie, 16 Dec). */}
          {owned === 0 ? <WardrobeBox pieces={0} /> : null}
          {/* The onboarding's pieces (Annie, 18 Dec 2026). Web twin: piece-grid.tsx. */}
          <EmptyState
            art={<PieceExamples width={234} />}
            title={copy.empty.title}
            body={copy.empty.body}
            action={{ label: `+ ${copy.empty.action}`, variant: 'primary', onPress: addPieces }}
            testID="wardrobe-empty"
          />
        </ScrollView>
      </PrimaryScope>
    );
  }

  const grid = layout === 'grid';
  return (
    <View className="flex-1">
      {/* Pinned with the tabs in the glass chrome; the count scrolls with the pieces (3b). */}
      <TabSticky className="px-5 pt-3">
        <FilterRow
          sheetCount={filters.sheetCount}
          onOpenSheet={() => setSheet(true)}
          seasons={[]}
          onRemoveSeason={() => undefined}
          quick={categories}
          active={filters.state.category ? [filters.state.category] : []}
          onToggle={filters.setCategory}
          allCount={allCount}
          onAll={() => filters.setCategory(null)}
          testID="wardrobe-filter-row"
        />
      </TabSticky>
      <FlatList
        {...tabScroll}
        testID="pieces-list"
        key={layout}
        data={shown}
        keyExtractor={(p) => p.id}
        numColumns={grid ? 2 : 1}
        contentContainerClassName={grid ? 'px-4 pb-8' : 'gap-[3px] px-5 pb-8'}
        ListHeaderComponent={
          <>
            {/* Under the filters on her whole wardrobe; a filter or a search puts it away (Annie,
                16 Dec: variant B). */}
            {owned !== null && !filters.active ? (
              <View className="pt-3">
                <WardrobeBox pieces={owned} />
              </View>
            ) : null}
            <SearchRow
              placeholder={copy.search.pieces}
              value={filters.state.query}
              onChange={filters.setQuery}
              layout={layout}
              onLayout={setLayout}
              testID="wardrobe-search"
            />
          </>
        }
        renderItem={({ item }) => {
          const open = () => router.push(`/piece/${item.id}`);
          return grid ? (
            // The one tile (Piece card design, 2 Dec): its star is a favourite, once it is read.
            <HeldTile
              piece={item}
              detail={pieceDetail(item)}
              onOpen={open}
              onDelete={() => setAsking(item.id)}
              {...(item.status === 'ready' ? { toggle: <PieceStar piece={item} /> } : {})}
            />
          ) : (
            // The shared piece row (canvas 3b): its wears at the right; a row carries no star.
            <CardRow
              piece={item}
              meta={pieceMeta(item)}
              lines={
                item.status === 'ready' ? null : (
                  <View className="flex-row items-center gap-2">
                    <Status status={pieceStatus(item)} />
                    {item.status === 'failed' ? (
                      // Audit F3: Try again on the row too.
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={copy.readAgainLabel(item.label)}
                        onPress={() => reread.mutate({ params: { id: item.id }, input: {} })}
                        hitSlop={12}
                        testID={`read-again-${item.id}`}
                      >
                        <Text size="small" className="underline">
                          {copy.readAgain}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                )
              }
              onOpen={open}
              swipe={{
                text: copy.card.swipeDelete,
                label: copy.deletePiece(item.label),
                onRemove: () => setAsking(item.id),
              }}
            />
          );
        }}
        onEndReachedThreshold={0.5}
        onEndReached={() => (hasNextPage ? void fetchNextPage() : undefined)}
        refreshControl={<RefreshControl {...pull} />}
        ListEmptyComponent={
          <View className="items-start gap-3 py-6">
            <Text tone="muted">{copy.filter.nothing}</Text>
            <Button variant="quiet" onPress={filters.clear}>
              {copy.filter.showEverything}
            </Button>
          </View>
        }
      />
      <WardrobeFilterSheet
        open={sheet}
        onClose={() => setSheet(false)}
        filters={filters}
        brands={summary.data?.brands ?? []}
        wearChoices={summary.data?.wearFor ?? []}
        count={total}
      />
      <DeletePieceDialog
        open={asking !== null}
        onDelete={() => {
          if (asking) remove.mutate({ params: { id: asking } });
          setAsking(null);
        }}
        onCancel={() => setAsking(null)}
      />
    </View>
  );
}

export function WardrobeView() {
  // `?segment=wishlist` opens a segment directly; the old `?segment=inbox` (Today, receipts)
  // now opens the pushed Inbox.
  const params = useLocalSearchParams<{ segment?: string; add?: string }>();
  const router = useRouter();
  const [segment, setSegment] = useState<Segment>(
    SEGMENTS.includes(params.segment as Segment) ? (params.segment as Segment) : 'pieces',
  );
  // A link into a Wardrobe already open (the saved suggestion's View) moves it to its segment.
  useEffect(() => {
    if (SEGMENTS.includes(params.segment as Segment)) setSegment(params.segment as Segment);
  }, [params.segment]);
  useEffect(() => {
    if (params.segment === 'inbox') {
      router.setParams({ segment: undefined });
      router.push('/wardrobe/inbox');
    }
  }, [params.segment, router]);
  // The + and the empty states open the Add pieces sheet (PRD rev 3 §7.4): the three tiles over
  // the Wardrobe, filing to the segment she is on.
  const [adding, setAddingOpen] = useState(false);
  const setAdding = (open: boolean) => {
    if (open) nativeAnalytics.track('add_pieces_drawer_opened', { source: 'wardrobe' });
    setAddingOpen(open);
  };
  const { features } = useFeatures();
  // `?add=wardrobe|wishlist` (addPiecesHref: "add another", the old /wardrobe/add address): the
  // sheet up over the segment the pieces go to.
  useEffect(() => {
    if (params.add !== 'wardrobe' && params.add !== 'wishlist') return;
    setSegment(params.add === 'wishlist' ? 'wishlist' : 'pieces');
    setAddingOpen(true);
    router.setParams({ add: undefined });
  }, [params.add, router]);
  // A link to the Shop while it is shut lands on her pieces.
  const shown: Segment = segment === 'shop' && !features.shop ? 'pieces' : segment;
  // Which segments show their empty state, whose primary button is the add there.
  const [emptyOwned, setEmptyOwned] = useState(false);
  const [emptyWishlist, setEmptyWishlist] = useState(false);
  const bare = (shown === 'pieces' && emptyOwned) || (shown === 'wishlist' && emptyWishlist);
  return (
    <TabScreen
      glass
      title={copy.title}
      toolbar={
        <HeaderRow
          segment={shown}
          onSegment={setSegment}
          shop={features.shop}
          addLabel={shown === 'wishlist' ? copy.header.savePiece : copy.header.addPiece}
          onAdd={bare ? null : () => setAdding(true)}
        />
      }
    >
      {shown === 'pieces' ? <Pieces onAdd={() => setAdding(true)} onEmpty={setEmptyOwned} /> : null}
      {shown === 'wishlist' ? <WishlistView onEmpty={setEmptyWishlist} /> : null}
      {shown === 'shop' ? <ShopView /> : null}
      <AddPiecesSheet
        open={adding}
        onClose={() => setAdding(false)}
        to={shown === 'wishlist' ? 'wishlist' : 'wardrobe'}
      />
    </TabScreen>
  );
}
