import { queryKeys, useApiMutation } from '@robes/api-client/react';
import type { ShopItem } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { Icon } from '@robes/icons/native';
import { useColor, useToast } from '@robes/ui-native';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FlatList, Linking, Pressable, View } from 'react-native';
import { TabSticky, useTabScroll } from '@/components/TabScreen';
import { CardTile } from '@/features/wardrobe/PieceCard';
import { nativeAnalytics } from '@/lib/analytics';
import { errorMessage } from '@/lib/errors';
import { ShopField, ShopPicture, ShopStatus, shopMeta, useShopSearch } from './ShopParts';

const copy = wardrobe.shop;

// Wardrobe › Shop (look prompt PRD H1–H6, designs D3, D4): the search line, then the pieces two
// across. A tile opens the shop's own page; its heart files the piece to her wishlist and says
// so. Web twin: app/src/components/shop/shop.tsx.
export function ShopView() {
  const shop = useShopSearch('wardrobe');
  const tabScroll = useTabScroll();
  const toast = useToast();
  const queryClient = useQueryClient();
  const ink = useColor('ink');
  const warm = useColor('accent-warm');
  // The pieces hearted from this search; the wishlist itself is the record.
  const [wished, setWished] = useState<readonly string[]>([]);
  const wish = useApiMutation('shop.wish', {
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.route('wishlist.list') });
      toast.show({ message: copy.wished(saved.label) });
      nativeAnalytics.track('shop_wishlisted', { surface: 'wardrobe' });
    },
    onError: (err, args) => {
      setWished((w) => w.filter((id) => id !== args.input.productId));
      toast.show({ message: errorMessage(err) });
    },
  });
  const heart = (item: ShopItem) => {
    if (wished.includes(item.id)) return;
    setWished((w) => [...w, item.id]);
    wish.mutate({ input: { productId: item.id } });
  };
  return (
    <View className="flex-1">
      <TabSticky className="px-5 pt-3 pb-2">
        <ShopField shop={shop} />
      </TabSticky>
      <FlatList
        {...tabScroll}
        testID="shop"
        data={shop.asked === null ? [] : (shop.results.data?.items ?? [])}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperClassName="gap-2"
        contentContainerClassName="gap-2 px-5 pb-8"
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={<ShopStatus shop={shop} />}
        renderItem={({ item }) => {
          const on = wished.includes(item.id);
          return (
            <CardTile
              piece={{
                id: item.id,
                label: item.name,
                category: item.category,
                categoryL2: null,
                brand: item.brand,
                image: null,
              }}
              photo={<ShopPicture item={item} />}
              status={{ text: shopMeta(item), warm: false }}
              compact
              openLabel={copy.open(item.name, item.retailer)}
              onOpen={() => {
                nativeAnalytics.track('shop_opened', { from: 'shop' });
                void Linking.openURL(item.url);
              }}
              onImage={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={on ? copy.wishedAlready(item.name) : copy.wish(item.name)}
                  accessibilityState={{ selected: on }}
                  onPress={() => heart(item)}
                  hitSlop={8}
                  className="size-7 items-center justify-center rounded-pill bg-surface-raised/90"
                  testID={`shop-heart-${item.id}`}
                >
                  <Icon name="heart" size={14} color={on ? warm : ink} filled={on} />
                </Pressable>
              }
            />
          );
        }}
      />
    </View>
  );
}
