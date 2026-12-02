'use client';

import { useApiAll } from '@robes/api-client/react';
import type { Piece, ShopItem, Wish } from '@robes/contracts';
import { lookbook, wardrobe } from '@robes/copy';
import { theName } from '@robes/core/looks';
import { Button, Subview, Tabs, Text } from '@robes/ui';
import { useEffect, useState } from 'react';
import { AddCircle } from '@/components/add-circle';
import { useAnalytics } from '@/components/analytics-provider';
import { useFeatures } from '@/components/features';
import { ShopField, ShopResults, ShopTile, useShopSearch } from '@/components/shop/shop-parts';
import { useShopWishes } from '@/components/shop/use-shop-wishes';
import { PieceToggle, StarButton } from '@/components/wardrobe/piece-card';
import { useRemoveWish } from '@/components/wardrobe/use-remove-wish';
import { useStarPiece } from '@/components/wardrobe/use-star-piece';
import { WardrobeGrid } from '@/components/wardrobe/wardrobe-grid';
import { addPiecesHref } from '@/lib/add-flow';
import {
  NO_PICKS,
  type Picks,
  pickCount,
  pickPiece,
  pickWish,
  shopFailed,
  shopSaved,
  shopTicked,
  tickShop,
  unwished,
} from '@/lib/picker-picks';
import { pieceDetail, wishDetail } from '@/lib/wardrobe';

const copy = lookbook.draftLook.picker;
const TABS = [wardrobe.segments.owned, wardrobe.segments.wishlist, wardrobe.segments.shop] as const;
type Tab = (typeof TABS)[number];

// What the picker is open for: pieces to add (any number), or the one to swap a row for (a found
// piece's too, from the found-piece sheet's Swap for one of mine). `ask`: Shop this piece — the
// swap opens on SHOP with these words in the prompt box, not sent, hers to send or refine.
// Native twin: PiecePicker.tsx.
export type PickerMode =
  | { add: true }
  | { swap: { key: string; name: string; category: string; ask?: string } };

// The Add Pieces picker (Front Door PRD rev 3 §4.6; Shop tab design, 2 Dec): a full-height subview
// with OWNED · WISHLIST · SHOP as underline tabs (Shop opens for an add and a swap alike, where the
// look takes Shop pieces and its flag is on) and the framed + for a new piece at the rail's end.
// Every tab is the shared tile two across: the photograph is the pick, with its tick circle, and
// the toggle beside the text keeps its own act — the star on her piece, the heart on a wish or a
// Shop piece. On SHOP she describes a piece and nothing shows until she sends; a tick files the
// piece to her wishlist there and then (it stays if she unticks or closes; only the heart removes
// it) and it joins the look as that wish, a piece to find already filed. A swap takes one pick
// across the three tabs and confirms with "Swap it in"; an add takes any number. Its + opens Add
// your pieces. Closing changes nothing on the look. Native twin:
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
  onPick: (pieces: Piece[], wishes: Wish[]) => void;
  // "Photograph one": the photograph files straight into her wardrobe and onto the look.
  onSnap?: (file: File) => void;
  // The look takes pieces from the Shop (its editor's add and swap): the SHOP tab opens.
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
  const wishes = (wishlist.data?.items ?? []).filter((w) => !onRack.includes(w.id));
  const [tab, setTab] = useState<Tab>(TABS[0]);
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [picks, setPicks] = useState<Picks<Piece, Wish>>(NO_PICKS);
  const single = swapping !== null;
  const surface = single ? 'swap' : 'add';
  const shop = useShopSearch(surface);
  const saved = useShopWishes(surface);
  const star = useStarPiece();
  const unwish = useRemoveWish();
  const features = useFeatures();
  const { track } = useAnalytics().analytics;
  const shopOpen = takesShop && features.shop;
  // The row's category leads a swap; everything is reset as the picker opens. Shop this piece
  // opens on SHOP with the piece described in the box, not sent.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per opening, not per prop.
  useEffect(() => {
    if (!open) return;
    track('swap_drawer_opened', { mode: swapping ? 'swap' : 'add' });
    setPicks(NO_PICKS);
    setQuery('');
    const ask = shopOpen ? swapping?.ask : undefined;
    if (ask) shop.fill(ask);
    else shop.clear();
    setTab(ask ? TABS[2] : TABS[0]);
    setCategory(ask ? null : (swapping?.category ?? null));
  }, [open]);
  // A tick on a Shop piece files it to her wishlist, once, and picks the wish it became; the tick
  // shows at once and comes off if the save fails (the store says why).
  const tick = (item: ShopItem) => {
    const wish = saved.wishOf(item.id);
    const filing = !wish && !picks.saving.includes(item.id);
    setPicks((p) => tickShop(p, item.id, wish, single));
    if (!filing) return;
    saved.save(item).then(
      (filed) => setPicks((p) => shopSaved(p, item.id, filed)),
      () => setPicks((p) => shopFailed(p, item.id)),
    );
  };
  // The heart alone saves or removes without picking; taken off a ticked piece, it unticks it.
  const heart = (item: ShopItem) => {
    const wish = saved.wishOf(item.id);
    if (wish) setPicks((p) => unwished(p, wish.id));
    saved.toggle(item);
  };
  const count = pickCount(picks);
  const confirm = () => {
    if (!count || picks.saving.length) return;
    onPick([...picks.pieces], [...picks.wishes]);
    if (picks.fromShop.length) track('shop_pieces_added', { count: picks.fromShop.length });
    onClose();
  };
  // The wishlist is always in reach, for a swap or an add (Annie, 16 and 20 Nov): a wish
  // comes in as a piece to find.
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
          disabled={count === 0 || picks.saving.length > 0}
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
          <div className="flex flex-col gap-4">
            <ShopField shop={shop} variant={single ? 'swap' : 'shop'} />
            <ShopResults shop={shop}>
              {(item) => (
                <ShopTile
                  item={item}
                  wishes={saved}
                  pick={{
                    on: shopTicked(picks, item.id, saved.wishOf(item.id)),
                    onToggle: () => tick(item),
                    onHeart: () => heart(item),
                  }}
                />
              )}
            </ShopResults>
          </div>
        ) : tab === TABS[1] ? (
          <WardrobeGrid
            pieces={wishlist.data ? wishes : undefined}
            picked={picks.wishes}
            onToggle={(wish) => setPicks((p) => pickWish(p, wish, single))}
            pickLabel={copy.pickWish}
            detail={wishDetail}
            toggle={(wish) => (
              <PieceToggle
                icon="heart"
                on
                place="tile"
                label={wardrobe.wishlist.unwish(wish.label)}
                onToggle={() => {
                  setPicks((p) => unwished(p, wish.id));
                  unwish.mutate({ params: { id: wish.id } });
                }}
              />
            )}
            query={query}
            onQuery={setQuery}
            category={category}
            onCategory={setCategory}
            empty={<Text tone="muted">{copy.wishEmpty}</Text>}
          />
        ) : (
          <WardrobeGrid
            pieces={pieces.data ? ready : undefined}
            picked={picks.pieces}
            onToggle={(piece) => setPicks((p) => pickPiece(p, piece, single))}
            detail={pieceDetail}
            toggle={(piece) => (
              <StarButton
                tile
                label={piece.label}
                on={piece.heroPosition !== null}
                onToggle={() => star.toggle(piece)}
              />
            )}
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
