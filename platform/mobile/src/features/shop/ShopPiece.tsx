import { queryKeys, useApi } from '@robes/api-client/react';
import type { ShopResults } from '@robes/contracts';
import { ui, wardrobe } from '@robes/copy';
import { formatPrice } from '@robes/core/wardrobe';
import { Button, EmptyState, fonts, Skeleton, Text } from '@robes/ui-native';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { PieceFooter, SparkleDisc } from '@/features/wardrobe/PieceFooter';
import { BarToggle, PieceHeader } from '@/features/wardrobe/PieceHeader';
import { nativeAnalytics } from '@/lib/analytics';
import { errorMessage } from '@/lib/errors';
import { ShopPicture } from './ShopParts';
import { useShopWishes } from './shop-wishes';

const copy = wardrobe.shop;

// A Shop piece's page (Shop tab design, 2 Dec): the piece page's anatomy in its Shop state. The
// bar with its name and the heart, the catalogue's picture whole on white, "DRESSES · MAX MARA"
// and the price; the sticky footer is Shop at {retailer}, which opens the shop's own page, with
// the sparkle beside it. It is read again by id, so the price and link are today's. Once saved
// (the heart, or the sparkle, which styles a wish) the page becomes the wish's own page in its
// place, so back still returns to her results; the sparkle opens it with the style box up. Web
// twin: app/src/components/shop/shop-piece.tsx.
export function ShopPiece({ id }: { id: string }) {
  const router = useRouter();
  const wishes = useShopWishes('wardrobe');
  const queryClient = useQueryClient();
  // Tapped from her results, the piece is already in hand: the page opens on it at once and asks
  // the catalogue nothing. A link straight to the page reads it by id.
  const query = useApi(
    'shop.product',
    { params: { id } },
    {
      initialData: () =>
        queryClient
          .getQueriesData<ShopResults>({ queryKey: queryKeys.route('shop.search') })
          .flatMap(([, found]) => found?.items ?? [])
          .find((item) => item.id === id),
      staleTime: 5 * 60_000,
    },
  );
  // The sparkle saved it: the wish's page opens on its style box.
  const styling = useRef(false);
  const wishId = wishes.wishOf(id)?.id;
  useEffect(() => {
    if (!wishId) return;
    router.replace({
      pathname: '/wish/[id]',
      params: { id: wishId, ...(styling.current ? { style: '1' } : {}) },
    });
  }, [wishId, router]);
  if (query.isPending) {
    return (
      <View className="flex-1" testID="shop-piece-loading">
        <PieceHeader title="" />
        <View className="gap-4 px-6">
          <Skeleton width="100%" aspectRatio={4 / 5} />
          <Skeleton shape="text" width="60%" height={28} />
        </View>
      </View>
    );
  }
  if (query.isError || !query.data) {
    return (
      <View className="flex-1">
        <PieceHeader title="" />
        {query.error?.code === 'not_found' ? (
          <Text tone="muted" className="px-5" testID="shop-piece-gone">
            {copy.gone}
          </Text>
        ) : (
          // Audit F5: an error is never a dead end.
          <EmptyState
            title={errorMessage(query.error)}
            action={{ label: ui.retry, onPress: () => void query.refetch() }}
          />
        )}
      </View>
    );
  }
  const item = query.data;
  const saved = wishes.saved(item.id);
  const eyebrow = copy.eyebrow(item.category, item.brand);
  const brand = item.brand?.trim() ?? '';
  // The wish's page takes this one's place as soon as the save lands (the effect above).
  const save = (style: boolean) => {
    if (style) styling.current = true;
    void wishes.save(item).catch(() => {
      styling.current = false;
    });
  };
  return (
    <View className="flex-1" testID="shop-piece">
      <PieceHeader
        title={item.name}
        trailing={
          <BarToggle
            icon="heart"
            on={saved}
            label={saved ? copy.unwish(item.name) : copy.wish(item.name)}
            onPress={() => save(false)}
            testID="shop-piece-heart"
          />
        }
      />
      <ScrollView contentContainerClassName="pb-10">
        <View className="bg-surface-raised p-10">
          <ShopPicture item={item} />
        </View>
        <View className="px-5 pt-5" style={{ gap: 6 }}>
          <Text
            className="text-ink-faint uppercase"
            style={{ fontFamily: fonts.sansRegular, fontSize: 10, letterSpacing: 2.2 }}
          >
            {brand ? eyebrow.slice(0, eyebrow.length - brand.length) : eyebrow}
            {brand ? (
              <Text
                className="text-accent-warm uppercase"
                style={{ fontFamily: fonts.sansRegular, fontSize: 10, letterSpacing: 2.2 }}
              >
                {brand}
              </Text>
            ) : null}
          </Text>
          <Text style={{ fontFamily: fonts.displayRegular, fontSize: 22, lineHeight: 24 }}>
            {formatPrice(item.price, item.currency) ?? ''}
          </Text>
          <Text
            className="text-ink-faint"
            style={{ fontFamily: fonts.sansRegular, fontSize: 10, lineHeight: 14 }}
          >
            {copy.note}
          </Text>
        </View>
      </ScrollView>
      <PieceFooter>
        <Button
          icon="external"
          className="flex-1"
          accessibilityHint={copy.open(item.name, item.retailer)}
          onPress={() => {
            nativeAnalytics.track('shop_opened', { from: 'shop' });
            void Linking.openURL(item.url);
          }}
          testID="shop-piece-link"
        >
          {copy.shopAt(item.retailer)}
        </Button>
        <SparkleDisc label={wardrobe.piece.stylePiece} onPress={() => save(true)} />
      </PieceFooter>
    </View>
  );
}
