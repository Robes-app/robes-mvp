import { queryKeys, useApi, useApiMutation } from '@robes/api-client/react';
import type { UpdateWishInput, Wish } from '@robes/contracts';
import { wardrobe as copy, ui } from '@robes/copy';
import { shopAsk, wishAction } from '@robes/core/shop';
import { shopName } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/native';
import {
  Button,
  EmptyState,
  ErrorText,
  Image,
  Skeleton,
  Tabs,
  useColor,
  useToast,
} from '@robes/ui-native';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { useShopFill } from '@/features/shop/ShopParts';
import { nativeAnalytics } from '@/lib/analytics';
import { errorMessage } from '@/lib/errors';
import { useFeatures } from '@/lib/features';
import { cutoutUri, renditionUri } from '@/lib/images';
import { type FieldInput, type PieceField, PieceFieldSheet } from './PieceFieldSheet';
import { BarToggle, PieceHeader } from './PieceHeader';
import { PieceRow, RecordRows, type RecordTab, type RecordValues } from './PieceRows';
import { PieceStyle } from './PieceStyle';
import { useRemoveWish } from './wishlist';

const TABS = [copy.piece.tabs.piece, copy.piece.tabs.colour, copy.piece.tabs.wearing] as const;
type TabLabel = (typeof TABS)[number];
const TAB_OF: Record<TabLabel, RecordTab> = {
  [copy.piece.tabs.piece]: 'piece',
  [copy.piece.tabs.colour]: 'colour',
  [copy.piece.tabs.wearing]: 'wearing',
};

// A wish's record as the drawers read it: a wish has a note, no wears and no seasons yet.
export function wishValues(wish: Wish): RecordValues & { category: string } {
  return {
    label: wish.label,
    brand: wish.brand,
    notes: wish.note,
    category: wish.category,
    categoryL2: wish.categoryL2,
    categoryL3: wish.categoryL3,
    colourShade: wish.colourShade,
    colourExtra: wish.colourExtra,
    print: wish.print,
    material: wish.material,
    wearFor: [],
    size: wish.size,
    price: wish.price,
    currency: wish.currency,
    seasonBand: null,
    // The shop her link goes to when she named none (a piece Robes picked, filed with its link).
    sourceLabel: wish.sourceLabel ?? shopName(wish.sourceUrl),
  };
}

// What a drawer wrote, in the wish's own fields.
export function wishInput(input: FieldInput): UpdateWishInput {
  const {
    notes,
    seasons: _seasons,
    seasonBand: _band,
    wearFor: _wear,
    hero: _hero,
    heroPosition: _pos,
    ...rest
  } = input;
  return { ...rest, ...(notes !== undefined ? { note: notes } : {}) };
}

// A wish's page (Front Door canvas 3b, PRD rev 3 §7.3; piece pages design, 2 Dec): the piece's
// anatomy — the bar with her name for it and the full rose heart, the photograph edge to edge,
// PIECE · COLOUR · WEARING over the record's rows with Brand and Shop (the retailer) — and the
// sticky footer: the way to the shop (wishAction: Shop at {retailer}, Find this piece when there
// is no link, Find similar when the link has gone) with the sparkle that styles it with her
// wardrobe (PieceStyle); Save to wardrobe is the quiet outline at the end of the page. The heart lets the wish go, behind Undo in the toast, and goes
// back; there is no Delete piece on a wish. A wish carries no wears yet ("New"), and its In looks,
// Seasons and Wear it for are drawn but wait for their data (Annie, 9 Nov). Web twin:
// app/src/components/wardrobe/wish-detail.tsx.
export function WishDetail({ id }: { id: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const ink = useColor('ink');
  const [field, setField] = useState<PieceField | null>(null);
  const [tab, setTab] = useState<TabLabel>(TABS[0]);
  const query = useApi('wishlist.get', { params: { id } });
  const update = useApiMutation('wishlist.update', {
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKeys.call('wishlist.get', { params: { id: saved.id } }), saved);
      await queryClient.invalidateQueries({ queryKey: queryKeys.route('wishlist.list') });
    },
  });
  // Save to wardrobe asks for nothing: the wish becomes a piece at once, said in a toast, and the
  // page becomes the piece's.
  const promote = useApiMutation('wishlist.promote', {
    onSuccess: async (piece) => {
      nativeAnalytics.track('wish_saved_to_wardrobe');
      toast.show({ message: copy.wishlist.toWardrobeToast });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.route('wishlist.list') }),
        queryClient.invalidateQueries({ queryKey: queryKeys.route('wardrobe.list') }),
        queryClient.invalidateQueries({ queryKey: queryKeys.route('wardrobe.summary') }),
      ]);
      router.replace({ pathname: '/piece/[id]', params: { id: piece.id } });
    },
    onError: (err) => toast.show({ message: errorMessage(err) }),
  });
  const remove = useRemoveWish();
  const { features } = useFeatures();
  const [, fillShop] = useShopFill();
  // A wish from the Shop asks whether the shop still sells it; any other wish has nothing to ask.
  const productId = query.data?.shopProductId ?? null;
  const live = useApi(
    'shop.product',
    { params: { id: productId ?? '' } },
    { enabled: features.shop && productId !== null, retry: false, staleTime: 5 * 60_000 },
  );
  const gone = live.error?.code === 'not_found';
  const retailer = query.data ? wishValues(query.data).sourceLabel : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: said once, when it is found gone.
  useEffect(() => {
    if (gone) toast.show({ message: copy.wishlist.unavailable(retailer) });
  }, [gone]);
  if (query.isPending) {
    return (
      <View className="gap-4 px-6">
        <Skeleton width="100%" aspectRatio={4 / 5} />
        <Skeleton shape="text" width="60%" height={28} />
      </View>
    );
  }
  if (query.isError || !query.data) {
    // Audit F5: an error is never a dead end.
    return (
      <EmptyState
        title={errorMessage(query.error)}
        action={{ label: ui.retry, onPress: () => void query.refetch() }}
      />
    );
  }
  const wish = query.data;
  const cutout = cutoutUri(wish.image);
  const uri = cutout ?? renditionUri(wish.image, 400);
  const values = wishValues(wish);
  const action = wishAction({ link: wish.sourceUrl !== null, gone, shopOpen: features.shop });
  // The Shop opens with its box filled from the wish and not sent, as Shop this piece does.
  const find = () => {
    fillShop(
      shopAsk({ name: wish.label, colour: wish.color, category: wish.category, brand: wish.brand }),
    );
    router.push('/wardrobe?segment=shop');
  };
  const toWardrobe = (variant: 'primary' | 'outline') => (
    <Button
      variant={variant}
      loading={promote.isPending}
      onPress={() => promote.mutate({ params: { id: wish.id } })}
      testID="wish-to-wardrobe"
    >
      {copy.wishlist.toWardrobe}
    </Button>
  );
  return (
    <View className="flex-1" testID="wish-detail">
      <PieceHeader
        title={wish.label}
        trailing={
          <BarToggle
            icon="heart"
            on
            label={copy.wishlist.unwish(wish.label)}
            onPress={() => {
              remove.mutate({ params: { id: wish.id } });
              router.back();
            }}
            testID="wish-heart"
          />
        }
      />
      <ScrollView contentContainerClassName="gap-5 pb-10">
        <View className="bg-surface-raised">
          {uri ? (
            <Image
              source={uri}
              alt={copy.photoAlt(wish.label)}
              blurhash={cutout ? null : wish.image?.blurhash}
              contentFit="contain"
            />
          ) : (
            <View
              accessibilityElementsHidden
              className="items-center justify-center"
              style={{ aspectRatio: 4 / 5 }}
            >
              <Icon name="heart" size={40} color={ink} />
            </View>
          )}
        </View>
        <View className="gap-5 px-5">
          <Tabs items={TABS} value={tab} onChange={setTab} testID="wish-tabs" />
          <RecordRows
            values={values}
            onField={setField}
            only={TAB_OF[tab]}
            wish
            wearing={
              <>
                <PieceRow first label={copy.piece.rows.worn} value={copy.card.new} />
                <PieceRow label={copy.piece.rows.inLooks} value={copy.piece.none} />
              </>
            }
          />
          {update.isError ? <ErrorText>{errorMessage(update.error)}</ErrorText> : null}
          {/* Save to wardrobe (PRD, 2 Dec): a quiet outline at the end of the page, as Delete piece
              is on her own; the footer's button is the way to the shop. */}
          {action === 'save' ? null : toWardrobe('outline')}
        </View>
      </ScrollView>
      <PieceFieldSheet
        piece={values}
        field={field}
        onClose={() => setField(null)}
        onSave={(input) => update.mutate({ params: { id: wish.id }, input: wishInput(input) })}
        saving={update.isPending}
      />
      {/* Style a piece on a wish (Annie, 24 Nov): see it with her wardrobe before buying it. */}
      <PieceStyle
        piece={wish}
        wish
        hidden={field !== null}
        action={
          action === 'shop' && wish.sourceUrl ? (
            <Button
              icon="external"
              onPress={() => {
                nativeAnalytics.track('shop_opened', { from: 'wish' });
                void Linking.openURL(wish.sourceUrl ?? '');
              }}
              testID="wish-shop-link"
            >
              {values.sourceLabel ? copy.shop.shopAt(values.sourceLabel) : copy.piece.openShop}
            </Button>
          ) : action === 'save' ? (
            toWardrobe('primary')
          ) : (
            <Button onPress={find} testID="wish-find">
              {action === 'similar' ? copy.wishlist.similar : copy.wishlist.find}
            </Button>
          )
        }
      />
    </View>
  );
}
