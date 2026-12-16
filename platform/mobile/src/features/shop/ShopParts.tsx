import { useApi } from '@robes/api-client/react';
import { SHOP_QUERY_MAX, SHOP_QUERY_MIN, type ShopItem } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { shopLink, shopSend } from '@robes/core/shop';
import { formatPrice } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/native';
import { shadowNative } from '@robes/tokens';
import { Eyebrow, FINE_EDGE, fonts, maxFontSizeMultiplier, Text, useColor } from '@robes/ui-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { SheetField } from '@/features/looks/DraftSheets';
import { PromptSend } from '@/features/looks/StylingCard';
import type { CardPiece, TileDetail } from '@/features/wardrobe/PieceCard';
import { nativeAnalytics } from '@/lib/analytics';
import { errorMessage } from '@/lib/errors';

const copy = wardrobe.shop;
// The longest link the Shop's box takes when a link goes to link import (ImportLinkInput's).
const LINK_MAX = 2048;

// A Shop piece as the one tile draws it (CardTile): its brand, name and price.
export const shopPiece = (item: ShopItem): CardPiece => ({
  id: item.id,
  label: item.name,
  category: item.category,
  categoryL2: null,
  brand: item.brand,
  image: null,
});
export const shopDetail = (item: ShopItem): TileDetail => ({
  text: formatPrice(item.price, item.currency) ?? '',
});

// What she last asked the Wardrobe's Shop, kept in memory (never the address) so the tab shows her
// results again when she comes back from a piece's page or another tab.
const askedKey = ['shop', 'asked'] as const;
const fillKey = ['shop', 'fill'] as const;

// Words handed to the Wardrobe's Shop from another screen (a wish's Find this piece): the box
// opens filled with them and not sent. They ride in memory, never the address. Web twin:
// useShopFill in app/src/components/shop/shop-parts.tsx.
export function useShopFill(): [string | null, (next: string | null) => void] {
  const queryClient = useQueryClient();
  const { data = null } = useQuery<string | null>({
    queryKey: fillKey,
    queryFn: () => queryClient.getQueryData<string | null>(fillKey) ?? null,
    initialData: null,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });
  return [data, (next) => queryClient.setQueryData<string | null>(fillKey, next)];
}

// Where a Shop search or heart happens: the Wardrobe's tab, or the picker on a swap or an add.
export type ShopSurface = 'wardrobe' | 'swap' | 'add';

// The Shop's one search (look prompt PRD H; Shop tab design, 2 Dec): the words in the box, what
// she sent, and the catalogue's answer to it. Nothing is asked until she sends; emptying the box
// forgets both and the resting state comes back. The picker's search is its own and starts
// afresh each time. Web twin: useShopSearch in app/src/components/shop/shop-parts.tsx.
export function useShopSearch(surface: ShopSurface) {
  const queryClient = useQueryClient();
  const kept = surface === 'wardrobe';
  const { data: remembered = null } = useQuery<string | null>({
    queryKey: askedKey,
    queryFn: () => queryClient.getQueryData<string | null>(askedKey) ?? null,
    initialData: null,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    enabled: kept,
  });
  const [own, setOwn] = useState<string | null>(null);
  const asked = kept ? remembered : own;
  const setAsked = (next: string | null) =>
    kept ? queryClient.setQueryData<string | null>(askedKey, next) : setOwn(next);
  const [words, setWords] = useState(asked ?? '');
  const results = useApi('shop.search', { input: { q: asked ?? '' } }, { enabled: asked !== null });
  const told = useRef<string | null>(null);
  const items = results.data?.items;
  useEffect(() => {
    if (asked === null || !items || told.current === asked) return;
    told.current = asked;
    nativeAnalytics.track('shop_searched', { surface, results: items.length });
  }, [asked, items, surface]);
  const clear = () => {
    told.current = null;
    setWords('');
    setAsked(null);
  };
  return {
    asked,
    words,
    // What she types; an emptied box clears the search.
    type: (next: string) => {
      setWords(next);
      if (!next.trim() && asked !== null) {
        told.current = null;
        setAsked(null);
      }
    },
    // Her words, a starter or a piece's name: the box shows them and they are searched at once.
    // Fewer than the catalogue takes sends nothing.
    search: (next: string) => {
      const q = next.trim().slice(0, SHOP_QUERY_MAX);
      setWords(q);
      if (q.length >= SHOP_QUERY_MIN) setAsked(q);
    },
    // Words put in the box for her to send or refine (Shop this piece): nothing is asked yet.
    fill: (next: string) => {
      told.current = null;
      setWords(next.trim().slice(0, SHOP_QUERY_MAX));
      setAsked(null);
    },
    clear,
    results,
  };
}
export type ShopSearch = ReturnType<typeof useShopSearch>;

// The prompt she describes a piece in (Shop tab design, 2 Dec): the look prompt's own field and
// send (SheetField, PromptSend) in a white card on a fine edge, 52 high — her words in the italic
// serif over the placeholder grey, the round ink send the sparkle, faded, while the box is empty
// and the arrow once she has typed. Return or the send searches; the send follows shopSend and
// the × empties the box and the results (PRD, prompt box). `raised`: the Wardrobe tab's soft shadow (none in the
// picker); `variant` swap: the picker's words on a swap. `onLink`: a pasted product link goes to
// link import instead of the search (link import handoff, 16 Dec 2026), so the box takes a whole
// link. Web twin: ShopField in shop-parts.tsx.
export function ShopField({
  shop,
  variant = 'shop',
  raised = false,
  onLink,
}: {
  shop: ShopSearch;
  variant?: 'shop' | 'swap';
  raised?: boolean;
  onLink?: (url: string) => void;
}) {
  const faint = useColor('ink-faint');
  const typed = shop.words.trim().length > 0;
  // The send rests dimmed on the search that stands, wakes as she edits and turns while it is out.
  const state = shopSend({
    words: shop.words,
    asked: shop.asked,
    searching: shop.asked !== null && shop.results.isFetching,
    min: SHOP_QUERY_MIN,
  });
  const send = () => {
    const link = onLink ? shopLink(shop.words) : null;
    if (link && onLink) {
      shop.clear();
      onLink(link);
    } else if (state.ready) shop.search(shop.words);
  };
  return (
    <View
      className="flex-row items-center gap-2 border-rule-mid bg-surface-raised"
      style={[
        { height: 52, borderRadius: 14, borderWidth: FINE_EDGE, paddingLeft: 16, paddingRight: 12 },
        raised ? shadowNative.float : null,
      ]}
    >
      <SheetField
        label={variant === 'swap' ? copy.swapLabel : copy.label}
        placeholder={variant === 'swap' ? copy.swapPlaceholder : copy.placeholder}
        value={shop.words}
        onChange={shop.type}
        onSend={send}
        disabled={false}
        autoFocus={false}
        maxLength={onLink ? LINK_MAX : SHOP_QUERY_MAX}
        faintHint
        minHeight={50}
        testID="shop-field"
      />
      {typed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.clear}
          onPress={shop.clear}
          testID="shop-clear"
          className="items-center justify-center"
          style={{ width: 32, height: 44, marginRight: -6 }}
        >
          <Icon name="close" size={14} color={faint} />
        </Pressable>
      ) : null}
      <PromptSend
        ready={state.ready}
        typed={state.glyph !== 'spark'}
        busy={state.glyph === 'spin'}
        onPress={send}
        testID="shop-send"
      />
    </View>
  );
}

// The resting Shop (Shop tab design, 2 Dec): "Start with" over four ways in, each a search at a
// tap. On the Wardrobe tab only, never in the picker. Web twin: ShopStarters in shop-parts.tsx.
export function ShopStarters({ shop }: { shop: ShopSearch }) {
  return (
    <View className="gap-2.5 pt-1" testID="shop-starters">
      <Eyebrow>{copy.startWith}</Eyebrow>
      <View className="flex-row flex-wrap gap-2" accessibilityLabel={copy.startWith}>
        {copy.starters.map((starter) => (
          <Pressable
            key={starter}
            accessibilityRole="button"
            accessibilityLabel={starter}
            onPress={() => {
              nativeAnalytics.track('shop_starter_tapped');
              shop.search(starter);
            }}
            hitSlop={{ top: 6, bottom: 6 }}
            className="justify-center rounded-pill border border-selected-line bg-surface-raised"
            // At least 32pt, growing with large text so the words are never clipped.
            style={{ minHeight: 32, paddingVertical: 6, paddingHorizontal: 13 }}
          >
            <Text
              maxFontSizeMultiplier={maxFontSizeMultiplier.control}
              className="text-ink"
              style={{ fontFamily: fonts.sans, fontSize: 12 }}
            >
              {starter}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// The catalogue's picture of a piece, shown from where it stands (Robes keeps no copy).
export function ShopPicture({ item }: { item: ShopItem }) {
  const faint = useColor('ink-faint');
  return item.image ? (
    <Image
      source={{ uri: item.image }}
      contentFit="contain"
      accessible={false}
      style={{ width: '100%', aspectRatio: 3 / 4 }}
    />
  ) : (
    <View className="w-full items-center justify-center" style={{ aspectRatio: 3 / 4 }}>
      <Icon name="shop" size={20} color={faint} />
    </View>
  );
}

// What stands over the grid (H3, H5, H9; Shop tab design, 2 Dec): nothing before a search; a
// spinner while it is asked; one line when nothing was found; the error line when it failed. No
// count, and nothing over results. The grid itself is the caller's list.
export function ShopStatus({ shop }: { shop: ShopSearch }): ReactNode {
  if (shop.asked === null) return null;
  if (shop.results.isError)
    return (
      <Text tone="danger" className="py-3">
        {errorMessage(shop.results.error)}
      </Text>
    );
  const items = shop.results.data?.items;
  if (!items) return <ActivityIndicator className="py-6" />;
  if (items.length === 0)
    return (
      <Text tone="muted" className="py-3" testID="shop-nothing">
        {copy.nothing}
      </Text>
    );
  return null;
}
