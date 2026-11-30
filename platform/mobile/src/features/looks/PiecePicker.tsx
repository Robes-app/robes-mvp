import type { Piece, ShopItem, Wish } from '@robes/contracts';
import { lookbook, wardrobe } from '@robes/copy';
import { theName } from '@robes/core/looks';
import { formatPrice } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/native';
import { Button, IconButton, PrimaryScope, Tabs, Text, useColor } from '@robes/ui-native';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, View } from 'react-native';
import { DetentSheet } from '@/components/DetentSheet';
import {
  ShopField,
  ShopPicture,
  ShopStatus,
  shopMeta,
  useShopSearch,
} from '@/features/shop/ShopParts';
import { addPiecesHref } from '@/features/wardrobe/add/flow';
import { useAllPieces } from '@/features/wardrobe/pieces';
import { WardrobeGrid } from '@/features/wardrobe/WardrobeGrid';
import { useAllWishes } from '@/features/wardrobe/wishlist';
import { nativeAnalytics } from '@/lib/analytics';
import { useFeatures } from '@/lib/features';

const copy = lookbook.draftLook.picker;
const match = lookbook.draftLook.capture.match;
const TABS = [wardrobe.segments.owned, wardrobe.segments.wishlist, wardrobe.segments.shop] as const;
type Tab = (typeof TABS)[number];

// What the picker is open for: pieces to add (any number), or the one to swap a row for.
// `match` (Capture PRD 1c.7) names her piece a found row is: one piece, its category leading and
// the piece Robes suggested already ticked.
export type PickerMode =
  | { add: true }
  | { swap: { key: string; name: string; category: string } }
  | { match: { key: string; name: string; category: string; suggestedId: string | null } };

type WishItem = Wish & { meta: string | null };

// The Add Pieces picker (Front Door PRD rev 3 §4.6; Felix's WardrobePicker): a full-height
// subview with OWNED · WISHLIST · SHOP as underline tabs (Shop opens for an add, where the look
// takes Shop pieces and its flag is on: look prompt PRD H7) and the framed + for a new piece at the rail's end; under them the WardrobeGrid —
// category chips with counts, the 3-up grid with a tick on every piece — and the ink ADD PIECES
// at the foot. A wish joins the rack as a piece to find. A swap picks one of her pieces or a wish and
// confirms with "Swap it in"; a match (a piece found in her photograph, Capture PRD 1c.7) picks
// the piece of hers it is, or a wish from her wishlist, under "Match to your wardrobe" and MATCH
// PIECE. Its + opens Add your pieces as elsewhere, and a piece she photographs there takes the
// found row; on WISHLIST the + saves the found piece as a new wish (TestFlight 20 Nov). On SHOP she
// searches and ticks pieces to buy, which join the rack as pieces to find. Closing
// changes nothing. Web twin:
// app/src/components/looks/piece-picker.tsx.
export function PiecePicker({
  mode,
  onRack,
  onClose,
  onPick,
  onSnap,
  onSaveWish,
  onAddPieces,
  onGone,
  shop: takesShop = false,
}: {
  mode: PickerMode | null;
  // The pieces and wishes already on the rack, by id.
  onRack: readonly string[];
  onClose: () => void;
  onPick: (pieces: Piece[], wishes: Wish[], shop: ShopItem[]) => void;
  // "Photograph one": the camera, and the photograph files straight in and onto the look.
  onSnap?: () => void;
  // A match's + on WISHLIST: the found piece is saved to her wishlist as a new wish.
  onSaveWish?: () => void;
  // Every other +: the Add pieces sheet over the look, once the picker has gone. Without it the
  // + opens the sheet over the Wardrobe.
  onAddPieces?: () => void;
  // The sheet has fully gone (on iOS, its dismissal finished).
  onGone?: () => void;
  // The look takes pieces from the Shop (an add on its editor): the SHOP tab opens.
  shop?: boolean;
}) {
  const router = useRouter();
  // What the + opens once the sheet has gone: iOS presents nothing over a sheet still leaving,
  // and a screen opened in that moment never showed and left the app stuck (TestFlight 20 Nov).
  const afterClose = useRef<(() => void) | null>(null);
  const open = mode !== null;
  const matching = mode && 'match' in mode ? mode.match : null;
  // One piece of hers, led by the row's category: a swap, or a match.
  const swapping = mode && 'swap' in mode ? mode.swap : matching;
  // Everything she has, never a first page (TestFlight, 16 Nov).
  const { pieces, isPending } = useAllPieces({ enabled: open });
  const wishlist = useAllWishes({ enabled: open });
  const ready = pieces.filter((p) => p.status === 'ready' && !onRack.includes(p.id));
  const wishes: WishItem[] = wishlist.wishes
    .filter((w) => !onRack.includes(w.id))
    .map((w) => ({ ...w, meta: formatPrice(w.price, w.currency) }));
  const [tab, setTab] = useState<Tab>(TABS[0]);
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Piece[]>([]);
  const [pickedWishes, setPickedWishes] = useState<WishItem[]>([]);
  const [pickedShop, setPickedShop] = useState<ShopItem[]>([]);
  const shop = useShopSearch('picker');
  const { features } = useFeatures();
  const ink = useColor('ink');
  // The row's category leads a swap; everything is reset as the picker opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per opening, not per prop.
  useEffect(() => {
    if (!open) return;
    nativeAnalytics.track('swap_drawer_opened', {
      mode: matching ? 'match' : swapping ? 'swap' : 'add',
    });
    setPicked([]);
    setPickedWishes([]);
    setPickedShop([]);
    shop.clear();
    setQuery('');
    setTab(TABS[0]);
    setCategory(swapping?.category ?? null);
  }, [open]);
  // A match opens with the piece Robes suggested ticked (Annie, 10 Nov), once her wardrobe is in.
  const suggestedId = matching?.suggestedId ?? null;
  const preselected = useRef<string | null>(null);
  const suggested = suggestedId ? ready.find((p) => p.id === suggestedId) : undefined;
  useEffect(() => {
    if (!open) {
      preselected.current = null;
      return;
    }
    if (!suggested || preselected.current === suggested.id) return;
    preselected.current = suggested.id;
    setPicked([suggested]);
  }, [open, suggested]);
  const toggle = (piece: Piece) => {
    if (swapping && !picked.some((x) => x.id === piece.id)) setPickedWishes([]);
    setPicked((p) =>
      p.some((x) => x.id === piece.id)
        ? p.filter((x) => x.id !== piece.id)
        : swapping
          ? [piece]
          : [...p, piece],
    );
  };
  // A swap takes one thing, her piece or a wish: picking one lets the other go.
  const toggleWish = (wish: WishItem) => {
    if (swapping && !pickedWishes.some((x) => x.id === wish.id)) setPicked([]);
    setPickedWishes((p) =>
      p.some((x) => x.id === wish.id)
        ? p.filter((x) => x.id !== wish.id)
        : swapping
          ? [wish]
          : [...p, wish],
    );
  };
  const toggleShop = (item: ShopItem) =>
    setPickedShop((p) =>
      p.some((x) => x.id === item.id) ? p.filter((x) => x.id !== item.id) : [...p, item],
    );
  const count = picked.length + pickedWishes.length + pickedShop.length;
  const confirm = () => {
    if (!count) return;
    onPick(
      picked,
      pickedWishes.map(({ meta: _meta, ...wish }) => wish),
      pickedShop,
    );
    if (pickedShop.length) nativeAnalytics.track('shop_pieces_added', { count: pickedShop.length });
    onClose();
  };
  const choose = (next: string | null) => {
    setQuery('');
    setCategory(next);
  };
  // The wishlist is always in reach, for a swap, an add or a match (Annie, 16 and 20 Nov): a wish
  // comes in as a piece to find.
  // The Shop adds pieces to find; a swap or a match takes one of hers or a wish.
  const shopOpen = takesShop && features.shop && !swapping;
  const off: Tab[] = shopOpen ? [] : [TABS[2]];
  const savingWish = matching !== null && tab === TABS[1] && onSaveWish !== undefined;
  return (
    <DetentSheet
      open={open}
      title={
        matching
          ? match.title
          : swapping
            ? copy.swapTitle(theName(swapping.name).replace(/^the /, ''))
            : copy.title
      }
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
          <Button disabled={count === 0} onPress={confirm} testID="picker-confirm">
            {matching ? match.cta : swapping ? copy.swapCta : copy.cta(count)}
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
              label={savingWish ? copy.addWish : copy.addNew}
              framed
              onPress={() => {
                onClose();
                // Saving a wish presents nothing, and the Wardrobe's add flow is a route.
                if (savingWish) onSaveWish?.();
                else if (!onAddPieces) router.push(addPiecesHref('wardrobe'));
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
            <ShopField shop={shop} />
            <FlatList
              data={shop.asked === null ? [] : (shop.results.data?.items ?? [])}
              keyExtractor={(item) => item.id}
              numColumns={3}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={<ShopStatus shop={shop} />}
              style={{ flex: 1 }}
              className="-mx-1.5"
              renderItem={({ item }) => {
                const ticked = pickedShop.some((x) => x.id === item.id);
                return (
                  <View style={{ width: '33.333%' }} className="mb-3 gap-1.5 px-1.5">
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityLabel={wardrobe.shop.pick(item.name)}
                      accessibilityState={{ checked: ticked }}
                      onPress={() => toggleShop(item)}
                      className={`overflow-hidden rounded-input border ${
                        ticked ? 'border-selected-line' : 'border-hairline'
                      }`}
                      testID={`shop-pick-${item.id}`}
                    >
                      <ShopPicture item={item} />
                      <View
                        className={`absolute top-1.5 right-1.5 size-5 items-center justify-center rounded-pill border ${
                          ticked
                            ? 'border-selected-line bg-selected'
                            : 'border-surface-raised bg-surface-raised/70'
                        }`}
                      >
                        {ticked ? <Icon name="check" size={11} color={ink} /> : null}
                      </View>
                    </Pressable>
                    <Text
                      size="small"
                      numberOfLines={1}
                      className="font-display"
                      style={{ lineHeight: 16 }}
                    >
                      {item.name}
                    </Text>
                    <Text size="caption" tone="muted" numberOfLines={1}>
                      {shopMeta(item)}
                    </Text>
                  </View>
                );
              }}
            />
          </View>
        ) : tab === TABS[1] ? (
          <WardrobeGrid
            pieces={wishlist.isPending ? undefined : wishes}
            picked={pickedWishes}
            onToggle={toggleWish}
            pickLabel={copy.pickWish}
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
            query={query}
            onQuery={setQuery}
            category={category}
            onCategory={setCategory}
            {...(onSnap
              ? {
                  onSnap: () => {
                    onClose();
                    onSnap();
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
