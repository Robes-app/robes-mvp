import { useApi } from '@robes/api-client/react';
import { SHOP_QUERY_MAX, SHOP_QUERY_MIN, type ShopItem } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { formatPrice } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/native';
import { FINE_EDGE, fonts, Text, useColor } from '@robes/ui-native';
import { Image } from 'expo-image';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { nativeAnalytics } from '@/lib/analytics';
import { errorMessage } from '@/lib/errors';

const copy = wardrobe.shop;

export const shopMeta = (item: ShopItem): string =>
  copy.meta(formatPrice(item.price, item.currency) ?? '', item.retailer);

// The Shop's one search (look prompt PRD H): what she sent, and the catalogue's answer to it.
// Nothing is asked until she sends, and clearing forgets both. Web twin: useShopSearch in
// app/src/components/shop/shop-parts.tsx.
export function useShopSearch(surface: 'wardrobe' | 'picker') {
  const [asked, setAsked] = useState<string | null>(null);
  const results = useApi('shop.search', { input: { q: asked ?? '' } }, { enabled: asked !== null });
  const told = useRef<string | null>(null);
  const items = results.data?.items;
  useEffect(() => {
    if (asked === null || !items || told.current === asked) return;
    told.current = asked;
    nativeAnalytics.track('shop_searched', { surface, results: items.length });
  }, [asked, items, surface]);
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
  const ink = useColor('ink');
  const bg = useColor('bg');
  const hint = useColor('placeholder');
  const ready = words.trim().length >= SHOP_QUERY_MIN;
  const standing = shop.asked !== null && shop.asked === words.trim();
  const send = () => {
    if (standing) {
      setWords('');
      shop.clear();
    } else if (ready) shop.search(words.trim());
  };
  return (
    <View
      className="min-h-11 flex-row items-center gap-2.5 rounded-pill border-rule-mid bg-surface-raised py-1.5 pr-1.5 pl-4"
      style={{ borderWidth: FINE_EDGE }}
    >
      <TextInput
        value={words}
        onChangeText={setWords}
        onSubmitEditing={() => (ready && !standing ? shop.search(words.trim()) : undefined)}
        maxLength={SHOP_QUERY_MAX}
        placeholder={copy.placeholder}
        placeholderTextColor={hint}
        accessibilityLabel={copy.placeholder}
        returnKeyType="search"
        autoCorrect={false}
        className="h-full min-w-0 flex-1 py-0"
        style={{ fontFamily: fonts.sans, fontSize: 14, color: ink, height: '100%' }}
        testID="shop-field"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={standing ? copy.clear : copy.search}
        accessibilityState={{ disabled: !standing && !ready }}
        onPress={send}
        hitSlop={6}
        className="size-8 items-center justify-center rounded-pill bg-ink"
        style={{ opacity: standing || ready ? 1 : 0.3 }}
        testID="shop-send"
      >
        <Icon name={standing ? 'close' : 'search'} size={14} color={bg} />
      </Pressable>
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

// What stands over the grid (H3, H5, H9): nothing before a search; a spinner while it is asked;
// then how many and how they are ordered; one line when nothing was found; the error line when
// it failed. The grid itself is the caller's list.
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
  return (
    <View className="gap-0.5 pt-1 pb-3">
      <Text
        className="text-[19px] text-ink-faint"
        style={{ fontFamily: fonts.displayItalic }}
        accessibilityLiveRegion="polite"
      >
        {wardrobe.header.count(items.length)}
      </Text>
      <Text size="caption" tone="muted">
        {copy.note}
      </Text>
    </View>
  );
}
