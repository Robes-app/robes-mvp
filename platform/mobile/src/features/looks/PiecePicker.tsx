import type { Piece, ShopItem, Wish } from '@robes/contracts';
import { lookbook, wardrobe } from '@robes/copy';
import { theName } from '@robes/core/looks';
import { Button, IconButton, PrimaryScope, Tabs, Text } from '@robes/ui-native';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Platform, View } from 'react-native';
import { DetentSheet } from '@/components/DetentSheet';
import {
  ShopField,
  ShopPicture,
  ShopStatus,
  shopDetail,
  shopPiece,
  useShopSearch,
} from '@/features/shop/ShopParts';
import { useShopWishes } from '@/features/shop/shop-wishes';
import { addPiecesHref } from '@/features/wardrobe/add/flow';
import {
  CardTile,
  FavouriteMark,
  pieceDetail,
  TileToggle,
  wishDetail,
} from '@/features/wardrobe/PieceCard';
import { useAllPieces } from '@/features/wardrobe/pieces';
import { WardrobeGrid } from '@/features/wardrobe/WardrobeGrid';
import { useAllWishes, useRemoveWish } from '@/features/wardrobe/wishlist';
import { nativeAnalytics } from '@/lib/analytics';
import { useFeatures } from '@/lib/features';

const copy = lookbook.draftLook.picker;
const TABS = [wardrobe.segments.owned, wardrobe.segments.wishlist, wardrobe.segments.shop] as const;
type Tab = (typeof TABS)[number];

// What the picker is open for: pieces to add (any number), or the one to swap a row for (a found
// piece's too, from the found-piece sheet's Swap for one of mine). `shop` on a swap: Shop this
// piece — it opens on SHOP with these words in the box, not yet sent.
export type PickerMode =
  | { add: true }
  | { swap: { key: string; name: string; category: string }; shop?: string };

// The Add Pieces picker (Front Door PRD rev 3 §4.6; Felix's WardrobePicker; Shop tab design,
// 2 Dec): a full-height subview with OWNED · WISHLIST · SHOP as underline tabs (Shop opens for an
// add and a swap alike, where the look takes Shop pieces and its flag is on) and the framed + for
// a new piece at the rail's end; under them the shared piece tile two across, its photograph the
// pick — her pieces and her wishes in the WardrobeGrid under category chips, the Shop's results
// under its prompt box — and the ink ADD PIECES at the foot. A wish joins the rack as a piece to
// find. A swap picks one thing across the three tabs and confirms with "Swap it in". On SHOP a
// tick files the piece to her wishlist at once (the heart fills) and picks that wish, so the look
// receives it as a wish from the WISHLIST tab; unticking leaves it on her wishlist, and only the
// heart takes it off (and unticks it). Its + opens Add your pieces. Closing changes nothing on
// the look. Web twin: app/src/components/looks/piece-picker.tsx.
export function PiecePicker({
  mode,
  onRack,
  onClose,
  onPick,
  onSnap,
  onAddPieces,
  onGone,
  shop: takesShop = false,
}: {
  mode: PickerMode | null;
  // The pieces and wishes already on the rack, by id.
  onRack: readonly string[];
  onClose: () => void;
  onPick: (pieces: Piece[], wishes: Wish[]) => void;
  // "Photograph one": the camera, and the photograph files straight in and onto the look.
  onSnap?: () => void;
  // Every other +: the Add pieces sheet over the look, once the picker has gone. Without it the
  // + opens the sheet over the Wardrobe.
  onAddPieces?: () => void;
  // The sheet has fully gone (on iOS, its dismissal finished).
  onGone?: () => void;
  // The look takes pieces from the Shop: the SHOP tab opens.
  shop?: boolean;
}) {
  const router = useRouter();
  // What the + opens once the sheet has gone: iOS presents nothing over a sheet still leaving,
  // and a screen opened in that moment never showed and left the app stuck (TestFlight 20 Nov).
  const afterClose = useRef<(() => void) | null>(null);
  const open = mode !== null;
  // One piece of hers, led by the row's category: a swap.
  const swapping = mode && 'swap' in mode ? mode.swap : null;
  // Everything she has, never a first page (TestFlight, 16 Nov).
  const { pieces, isPending } = useAllPieces({ enabled: open });
  const wishlist = useAllWishes({ enabled: open });
  const ready = pieces.filter((p) => p.status === 'ready' && !onRack.includes(p.id));
  const wishes = wishlist.wishes.filter((w) => !onRack.includes(w.id));
  const [tab, setTab] = useState<Tab>(TABS[0]);
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Piece[]>([]);
  const [pickedWishes, setPickedWishes] = useState<Wish[]>([]);
  // The Shop results she ticked; each is a wish as soon as its save lands.
  const [tickedShop, setTickedShop] = useState<ShopItem[]>([]);
  const [confirming, setConfirming] = useState(false);
  const surface = swapping ? 'swap' : 'add';
  const shop = useShopSearch(surface);
  const saved = useShopWishes(surface);
  const removeWish = useRemoveWish();
  const { features } = useFeatures();
  // The Shop is always in reach where the look takes its pieces, for a swap or an add.
  const shopOpen = takesShop && features.shop;
  // The row's category leads a swap; everything is reset as the picker opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per opening, not per prop.
  useEffect(() => {
    if (!open) return;
    nativeAnalytics.track('swap_drawer_opened', {
      mode: swapping ? 'swap' : 'add',
    });
    setPicked([]);
    setPickedWishes([]);
    setTickedShop([]);
    setConfirming(false);
    setQuery('');
    setCategory(swapping?.category ?? null);
    // Shop this piece: the Shop's box holds the piece's description, hers to send or refine.
    const asking = mode && 'swap' in mode && shopOpen ? mode.shop : undefined;
    if (asking === undefined) {
      shop.clear();
      setTab(TABS[0]);
    } else {
      shop.fill(asking);
      setTab(TABS[2]);
    }
  }, [open]);
  // A ticked Shop piece stays ticked only while it is saved: a save that fails, or its heart
  // taken off, unticks it.
  const shopPicks = tickedShop.filter((item) => saved.saved(item.id));
  const shopWishIds = shopPicks.flatMap((item) => saved.wishOf(item.id)?.id ?? []);
  const toggle = (piece: Piece) => {
    if (swapping && !picked.some((x) => x.id === piece.id)) {
      setPickedWishes([]);
      setTickedShop([]);
    }
    setPicked((p) =>
      p.some((x) => x.id === piece.id)
        ? p.filter((x) => x.id !== piece.id)
        : swapping
          ? [piece]
          : [...p, piece],
    );
  };
  // A swap takes one thing, her piece, a wish or a Shop piece: picking one lets the others go.
  const toggleWish = (wish: Wish) => {
    // A wish she ticked on SHOP is the same pick, shown ticked here too.
    const fromShop = shopPicks.find((item) => saved.wishOf(item.id)?.id === wish.id);
    if (fromShop) {
      setTickedShop((p) => p.filter((x) => x.id !== fromShop.id));
      return;
    }
    if (swapping && !pickedWishes.some((x) => x.id === wish.id)) {
      setPicked([]);
      setTickedShop([]);
    }
    setPickedWishes((p) =>
      p.some((x) => x.id === wish.id)
        ? p.filter((x) => x.id !== wish.id)
        : swapping
          ? [wish]
          : [...p, wish],
    );
  };
  // The tick on a Shop result (decision 2): it is filed to her wishlist at the tick and picked as
  // that wish. Unticking only unpicks; the wish stays.
  const toggleShop = (item: ShopItem) => {
    if (shopPicks.some((x) => x.id === item.id)) {
      setTickedShop((p) => p.filter((x) => x.id !== item.id));
      return;
    }
    if (swapping) {
      setPicked([]);
      setPickedWishes([]);
    }
    setTickedShop((p) => (swapping ? [item] : [...p.filter((x) => x.id !== item.id), item]));
    // A failed save empties the heart, which unticks it; the store says why.
    void saved.save(item).catch(() => undefined);
  };
  const wishPicks = pickedWishes.filter((w) => !shopWishIds.includes(w.id));
  const count = picked.length + wishPicks.length + shopPicks.length;
  const confirm = async () => {
    if (!count || confirming) return;
    setConfirming(true);
    // A tick whose save is still on its way is waited for; one that fails is left out.
    const filed = await Promise.all(shopPicks.map((item) => saved.save(item).catch(() => null)));
    const fromShop = filed.filter((w): w is Wish => w !== null);
    setConfirming(false);
    const wishesIn = [
      ...wishPicks,
      ...fromShop.filter((w) => !wishPicks.some((x) => x.id === w.id)),
    ];
    if (picked.length + wishesIn.length === 0) return;
    onPick(picked, wishesIn);
    if (fromShop.length) nativeAnalytics.track('shop_pieces_added', { count: fromShop.length });
    onClose();
  };
  const choose = (next: string | null) => {
    setQuery('');
    setCategory(next);
  };
  const off: Tab[] = shopOpen ? [] : [TABS[2]];
  // Disabled, the button says what it needs (sheet taps brief, 9 Dec).
  const cta = swapping ? (count === 0 ? copy.swapNone : copy.swapCta) : copy.cta(count);
  return (
    <DetentSheet
      open={open}
      title={swapping ? copy.swapTitle(theName(swapping.name).replace(/^the /, '')) : copy.title}
      onClose={onClose}
      onClosed={() => {
        onGone?.();
        const then = afterClose.current;
        afterClose.current = null;
        then?.();
      }}
      testID="piece-picker"
      footer={
        <PrimaryScope>
          <Button
            disabled={count === 0}
            loading={confirming}
            loadingLabel={cta}
            onPress={() => void confirm()}
            testID="picker-confirm"
          >
            {cta}
          </Button>
        </PrimaryScope>
      }
    >
      <View className="flex-1 gap-3">
        <Tabs
          items={TABS}
          value={tab}
          onChange={(next) => {
            setTab(next);
            choose(null);
          }}
          icons={{
            [wardrobe.segments.owned]: 'wardrobe',
            [wardrobe.segments.wishlist]: 'heart',
            [wardrobe.segments.shop]: 'shop',
          }}
          disabled={off}
          trailing={
            <IconButton
              icon="plus"
              label={copy.addNew}
              framed
              onPress={() => {
                onClose();
                // The Wardrobe's add flow is a route.
                if (!onAddPieces) router.push(addPiecesHref('wardrobe'));
                else if (Platform.OS === 'ios') afterClose.current = onAddPieces;
                else onAddPieces();
              }}
              testID="picker-add-new"
            />
          }
          testID="picker-tabs"
        />
        {tab === TABS[2] ? (
          <View className="flex-1 gap-3">
            <ShopField shop={shop} variant={swapping ? 'swap' : 'shop'} />
            <FlatList
              data={shop.asked === null ? [] : (shop.results.data?.items ?? [])}
              keyExtractor={(item) => item.id}
              numColumns={2}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                <View className="px-1">
                  <ShopStatus shop={shop} />
                </View>
              }
              style={{ flex: 1 }}
              className="-mx-1"
              contentContainerClassName="pb-4"
              renderItem={({ item }) => {
                const ticked = shopPicks.some((x) => x.id === item.id);
                const on = saved.saved(item.id);
                return (
                  <CardTile
                    piece={shopPiece(item)}
                    detail={shopDetail(item)}
                    photo={<ShopPicture item={item} />}
                    pick={{
                      on: ticked,
                      label: ticked
                        ? wardrobe.shop.picked(item.name)
                        : wardrobe.shop.pick(item.name),
                      onToggle: () => toggleShop(item),
                      testID: `shop-pick-${item.id}`,
                    }}
                    toggle={
                      <TileToggle
                        icon="heart"
                        on={on}
                        label={on ? wardrobe.shop.unwish(item.name) : wardrobe.shop.wish(item.name)}
                        onPress={() => saved.toggle(item)}
                        testID={`shop-heart-${item.id}`}
                      />
                    }
                  />
                );
              }}
            />
          </View>
        ) : tab === TABS[1] ? (
          <WardrobeGrid
            pieces={wishlist.isPending ? undefined : wishes}
            picked={wishes.filter(
              (w) => pickedWishes.some((x) => x.id === w.id) || shopWishIds.includes(w.id),
            )}
            onToggle={toggleWish}
            pickLabel={copy.pickWish}
            detail={wishDetail}
            // Her wish's own act: the full heart lets it go, behind Undo, and unpicks it.
            toggle={(w) => (
              <TileToggle
                icon="heart"
                on
                label={wardrobe.wishlist.unwish(w.label)}
                onPress={() => {
                  setPickedWishes((p) => p.filter((x) => x.id !== w.id));
                  removeWish.mutate({ params: { id: w.id } });
                }}
              />
            )}
            query={query}
            onQuery={setQuery}
            category={category}
            onCategory={setCategory}
            empty={<Text tone="muted">{copy.wishEmpty}</Text>}
            grow
          />
        ) : (
          <WardrobeGrid
            pieces={isPending ? undefined : ready}
            picked={picked}
            onToggle={toggle}
            detail={pieceDetail}
            toggle={(p) => <FavouriteMark piece={p} />}
            query={query}
            onQuery={setQuery}
            category={category}
            onCategory={setCategory}
            {...(onSnap
              ? {
                  // The camera (or the Agree sheet before it) once the picker has gone: iOS
                  // presents nothing over a sheet still leaving.
                  onSnap: () => {
                    onClose();
                    if (Platform.OS === 'ios') afterClose.current = onSnap;
                    else onSnap();
                  },
                }
              : {})}
            empty={<Text tone="muted">{copy.empty}</Text>}
            grow
          />
        )}
      </View>
    </DetentSheet>
  );
}
