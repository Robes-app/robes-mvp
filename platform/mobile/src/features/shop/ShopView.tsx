import { wardrobe } from '@robes/copy';
import { useRouter } from 'expo-router';
import { FlatList, View } from 'react-native';
import { TabSticky, useTabScroll } from '@/components/TabScreen';
import { CardTile, TileToggle } from '@/features/wardrobe/PieceCard';
import {
  ShopField,
  ShopPicture,
  ShopStarters,
  ShopStatus,
  shopDetail,
  shopPiece,
  useShopSearch,
} from './ShopParts';
import { useShopWishes } from './shop-wishes';

const copy = wardrobe.shop;

// Wardrobe › Shop (look prompt PRD H1–H6; Shop tab design, 2 Dec): the prompt, the four starters
// while it rests, then the pieces two across. A tile opens the piece's own page (ShopPiece); its
// heart saves it to her wishlist, or lets it go, and says so. Web twin:
// app/src/components/shop/shop.tsx.
export function ShopView() {
  const shop = useShopSearch('wardrobe');
  const wishes = useShopWishes('wardrobe');
  const tabScroll = useTabScroll();
  const router = useRouter();
  return (
    <View className="flex-1">
      <TabSticky className="px-5 pt-5 pb-2">
        <ShopField shop={shop} raised />
      </TabSticky>
      <FlatList
        {...tabScroll}
        testID="shop"
        data={shop.asked === null ? [] : (shop.results.data?.items ?? [])}
        keyExtractor={(item) => item.id}
        numColumns={2}
        contentContainerClassName="px-4 pt-2 pb-8"
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View className="px-1">
            {shop.asked === null ? <ShopStarters shop={shop} /> : <ShopStatus shop={shop} />}
          </View>
        }
        renderItem={({ item }) => {
          const on = wishes.saved(item.id);
          // One she has saved is a wish now: its own page.
          const wish = wishes.wishOf(item.id);
          return (
            <CardTile
              piece={shopPiece(item)}
              detail={shopDetail(item)}
              photo={<ShopPicture item={item} />}
              openLabel={copy.view(item.name)}
              onOpen={() =>
                router.push(
                  wish
                    ? { pathname: '/wish/[id]', params: { id: wish.id } }
                    : { pathname: '/shop-piece/[id]', params: { id: item.id } },
                )
              }
              toggle={
                <TileToggle
                  icon="heart"
                  on={on}
                  label={on ? copy.unwish(item.name) : copy.wish(item.name)}
                  onPress={() => wishes.toggle(item)}
                  testID={`shop-heart-${item.id}`}
                />
              }
            />
          );
        }}
      />
    </View>
  );
}
