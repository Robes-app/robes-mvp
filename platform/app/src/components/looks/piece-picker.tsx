'use client';

import { useApiAll } from '@robes/api-client/react';
import type { Piece, ShopItem, Wish } from '@robes/contracts';
import { lookbook, wardrobe } from '@robes/copy';
import { theName } from '@robes/core/looks';
import { formatPrice } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/web';
import { Button, Subview, Tabs, Text } from '@robes/ui';
import { useEffect, useState } from 'react';
import { AddCircle } from '@/components/add-circle';
import { useAnalytics } from '@/components/analytics-provider';
import { useFeatures } from '@/components/features';
import {
  ShopField,
  ShopPicture,
  ShopResults,
  shopMeta,
  useShopSearch,
} from '@/components/shop/shop-parts';
import { WardrobeGrid } from '@/components/wardrobe/wardrobe-grid';
import { addPiecesHref } from '@/lib/add-flow';

const copy = lookbook.draftLook.picker;
const TABS = [wardrobe.segments.owned, wardrobe.segments.wishlist, wardrobe.segments.shop] as const;
type Tab = (typeof TABS)[number];

// What the picker is open for: pieces to add (any number), or the one to swap a row for (a found
// piece's too, from the found-piece sheet's Swap for one of mine). Native twin: PiecePicker.tsx.
export type PickerMode = { add: true } | { swap: { key: string; name: string; category: string } };

type WishItem = Wish & { meta: string | null };

// The Add Pieces picker (Front Door PRD rev 3 §4.6; Felix's WardrobePicker): a full-height
// subview with OWNED · WISHLIST · SHOP as underline tabs (Shop opens for an add, where the look
// takes Shop pieces and its flag is on: look prompt PRD H7) and the framed + for a new piece at the rail's end; under them the WardrobeGrid —
// category chips with counts, the 3-up grid with a tick on every piece — and the ink ADD PIECES
// at the foot. A wish joins the rack as a piece to find. A swap picks one of her pieces or a wish and
// confirms with "Swap it in". Its + opens Add your pieces. On SHOP she searches and
// ticks pieces to buy, which join the rack as pieces to find. Closing changes nothing. Native twin:
// mobile/src/features/looks/PiecePicker.tsx.
export function PiecePicker({
  mode,
  onRack,
  onClose,
  onPick,
  onSnap,
  shop: takesShop = false,
}: {
  mode: PickerMode | null;
  // The pieces and wishes already on the rack, by id.
  onRack: readonly string[];
  onClose: () => void;
  onPick: (pieces: Piece[], wishes: Wish[], shop: ShopItem[]) => void;
  // "Photograph one": the photograph files straight into her wardrobe and onto the look.
  onSnap?: (file: File) => void;
  // The look takes pieces from the Shop (an add on its editor): the SHOP tab opens.
  shop?: boolean;
}) {
  const open = mode !== null;
  // One piece of hers, led by the row's category: a swap.
  const swapping = mode && 'swap' in mode ? mode.swap : null;
  const pieces = useApiAll('wardrobe.list', { input: { limit: 100 } }, { enabled: open });
  const wishlist = useApiAll('wishlist.list', { input: { limit: 100 } }, { enabled: open });
  const ready = (pieces.data?.items ?? []).filter(
    (p) => p.status === 'ready' && !onRack.includes(p.id),
  );
  const wishes: WishItem[] = (wishlist.data?.items ?? [])
    .filter((w) => !onRack.includes(w.id))
    .map((w) => ({ ...w, meta: formatPrice(w.price, w.currency) }));
  const [tab, setTab] = useState<Tab>(TABS[0]);
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Piece[]>([]);
  const [pickedWishes, setPickedWishes] = useState<WishItem[]>([]);
  const [pickedShop, setPickedShop] = useState<ShopItem[]>([]);
  const shop = useShopSearch('picker');
  const features = useFeatures();
  const { track } = useAnalytics().analytics;
  // The row's category leads a swap; everything is reset as the picker opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per opening, not per prop.
  useEffect(() => {
    if (!open) return;
    track('swap_drawer_opened', { mode: swapping ? 'swap' : 'add' });
    setPicked([]);
    setPickedWishes([]);
    setPickedShop([]);
    shop.clear();
    setQuery('');
    setTab(TABS[0]);
    setCategory(swapping?.category ?? null);
  }, [open]);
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
    if (pickedShop.length) track('shop_pieces_added', { count: pickedShop.length });
    onClose();
  };
  // The wishlist is always in reach, for a swap or an add (Annie, 16 and 20 Nov): a wish
  // comes in as a piece to find.
  // The Shop adds pieces to find; a swap takes one of hers or a wish.
  const shopOpen = takesShop && features.shop && !swapping;
  const off: Tab[] = shopOpen ? [] : [TABS[2]];
  return (
    <Subview
      open={open}
      title={swapping ? copy.swapTitle(theName(swapping.name).replace(/^the /, '')) : copy.title}
      onBack={onClose}
      testId="piece-picker"
      footer={
        <Button
          variant="primary"
          block
          disabled={count === 0}
          onClick={confirm}
          data-testid="picker-confirm"
        >
          {swapping ? copy.swapCta : copy.cta(count)}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <Tabs
          items={TABS}
          value={tab}
          onChange={(next) => {
            setTab(next);
            setQuery('');
            setCategory(null);
          }}
          label={copy.title}
          icons={{
            [wardrobe.segments.owned]: 'wardrobe',
            [wardrobe.segments.wishlist]: 'heart',
            [wardrobe.segments.shop]: 'shop',
          }}
          disabled={off}
          trailing={<AddCircle href={addPiecesHref('wardrobe')} label={copy.addNew} />}
        />
        {tab === TABS[2] ? (
          <div className="flex flex-col gap-3">
            <ShopField shop={shop} />
            <ShopResults shop={shop} columns={3}>
              {(item) => {
                const ticked = pickedShop.some((x) => x.id === item.id);
                return (
                  <>
                    <button
                      type="button"
                      aria-pressed={ticked}
                      aria-label={wardrobe.shop.pick(item.name)}
                      onClick={() => toggleShop(item)}
                      data-testid={`shop-pick-${item.id}`}
                      className={`relative flex w-full flex-col overflow-hidden rounded-input border text-left focus-visible:outline-[1.5px] focus-visible:outline-focus-ring focus-visible:outline-offset-2 ${
                        ticked ? 'border-selected-line' : 'border-hairline'
                      }`}
                    >
                      <ShopPicture item={item} />
                      <span
                        aria-hidden
                        className={`absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-pill border text-ink ${
                          ticked
                            ? 'border-selected-line bg-selected'
                            : 'border-surface-raised bg-surface-raised/70'
                        }`}
                      >
                        {ticked ? <Icon name="check" size={11} /> : null}
                      </span>
                    </button>
                    <span className="mt-1.5 truncate font-display text-ink text-sm leading-tight">
                      {item.name}
                    </span>
                    <span className="truncate font-sans text-[11px] text-ink-muted">
                      {shopMeta(item)}
                    </span>
                  </>
                );
              }}
            </ShopResults>
          </div>
        ) : tab === TABS[1] ? (
          <WardrobeGrid
            pieces={wishlist.data ? wishes : undefined}
            picked={pickedWishes}
            onToggle={toggleWish}
            pickLabel={copy.pickWish}
            query={query}
            onQuery={setQuery}
            category={category}
            onCategory={setCategory}
            empty={<Text tone="muted">{copy.wishEmpty}</Text>}
          />
        ) : (
          <WardrobeGrid
            pieces={pieces.data ? ready : undefined}
            picked={picked}
            onToggle={toggle}
            query={query}
            onQuery={setQuery}
            category={category}
            onCategory={setCategory}
            {...(onSnap
              ? {
                  onSnap: (file: File) => {
                    onSnap(file);
                    onClose();
                  },
                }
              : {})}
            empty={<Text tone="muted">{copy.empty}</Text>}
          />
        )}
      </div>
    </Subview>
  );
}
