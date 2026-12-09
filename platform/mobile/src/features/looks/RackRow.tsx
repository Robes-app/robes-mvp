import type { PieceImage } from '@robes/contracts';
import { lookbook as copy, ui } from '@robes/copy';
import { nameNoBrand, type RackRow } from '@robes/core/looks';
import { Icon } from '@robes/icons/native';
import { FINE_EDGE, fonts, maxFontSizeMultiplier, Text, useColor } from '@robes/ui-native';
import { Pressable, View } from 'react-native';
import { CardRow, Photo } from '@/features/wardrobe/PieceCard';

// A row's one action (Edit look redesign, Piece row states, 1 Dec): a 30pt white disc on a fine
// edge, in a 40 × 44 target. Web twin: rack-row.tsx RowDisc.
function RowDisc({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: 'wardrobe';
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const ink = useColor('ink');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="items-center justify-center"
      style={{ width: 40, height: 44 }}
      {...(testID ? { testID } : {})}
    >
      <View
        className="items-center justify-center rounded-pill border-rule-mid bg-surface-raised"
        style={{ width: 30, height: 30, borderWidth: FINE_EDGE }}
      >
        <Icon name={icon} size={15} color={ink} />
      </View>
    </Pressable>
  );
}

// A Shop piece (one Robes proposes new, not a wish or a found piece) reads "{brand} · Shop" in
// every context (docked prompt PRD W6); anything else its brand, or a find's retailer.
// Web twin: rack-row.tsx shopMaker.
function shopMaker(row: RackRow, brand: string): string {
  const p = row.proposal;
  const maker = brand || p?.retailerHint?.trim() || '';
  return p && !p.wishlisted && !p.capture && maker ? copy.rack.shop(maker) : maker;
}

// One piece on a look's rack: the shared piece row (CardRow) with the look's own say (Edit look
// redesign, Piece row states, 1 Dec). Status is carried by the card: her piece sits on a solid
// edge with the sage tick, the swap hanger and ›; a wish on a solid edge with its filled rose
// heart and ›; a piece to find (a Shop piece) on a dashed edge with its heart, price and ›. A
// swipe left takes it off this look (`onRemove`; Undo lives in the toast). A tap opens the piece.
// A swap by her hand carries no trace (Annie, 1 Dec: "if it's swapped, it's swapped"); a row
// Robes swapped from the prompt carries a second line, Swapped in for and the piece it replaced,
// with Undo, which puts that piece back with no toast (`swappedFor`). Web twin: rack-row.tsx.
export function RackRowCard({
  row,
  image,
  styled,
  onOpen,
  onSwap,
  onWish,
  onRemove,
  swappedFor,
}: {
  row: RackRow;
  image?: PieceImage | null;
  styled?: string | null;
  swappedFor?: { name: string; image: PieceImage | null; onUndo: () => void };
  onOpen?: () => void;
  onSwap?: () => void;
  onWish?: () => void;
  onRemove?: () => void;
}) {
  const brand = row.brand?.trim() || '';
  const name = nameNoBrand(row.name, brand);
  const proposal = row.proposal;
  const meta = rackMeta(row);
  const rose = useColor('accent-warm');
  const muted = useColor('ink-muted');
  // A piece to find reads heart · price · › (the action first, then the price).
  const actions = proposal ? (
    <View className="flex-row items-center">
      {onWish ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.rack.save(name)}
          accessibilityState={{ selected: !!proposal.wishlisted }}
          onPress={proposal.wishlisted ? undefined : onWish}
          className="items-center justify-center"
          style={{ width: 40, height: 44 }}
          testID={`rack-heart-${row.key}`}
        >
          <Icon
            name="heart"
            size={16}
            color={proposal.wishlisted ? rose : muted}
            filled={!!proposal.wishlisted}
          />
        </Pressable>
      ) : null}
      {meta ? (
        <Text accessibilityLabel={meta.label} tone="faint" style={{ fontSize: 11 }}>
          {meta.text}
        </Text>
      ) : null}
    </View>
  ) : onSwap ? (
    <RowDisc
      icon="wardrobe"
      label={copy.rack.swap(name)}
      onPress={onSwap}
      testID={`rack-swap-${row.key}`}
    />
  ) : null;
  return (
    <CardRow
      piece={{
        id: row.key,
        label: name,
        category: row.category,
        categoryL2: row.categoryL2 ?? null,
        brand: brand || null,
        image: image ?? null,
      }}
      {...(row.role ? { role: copy.rack.roles[row.role] } : {})}
      maker={shopMaker(row, brand)}
      dashed={!!proposal && !proposal.wishlisted}
      owned={!!row.pieceId}
      action={actions}
      lines={
        styled ? (
          <Text numberOfLines={1} tone="muted" italic style={{ fontSize: 11 }}>
            {styled}
          </Text>
        ) : null
      }
      {...(onOpen ? { onOpen } : {})}
      openLabel={copy.rack.open(name)}
      {...(onRemove ? { swipe: { label: copy.rack.remove(name), onRemove } } : {})}
      {...(swappedFor ? { below: <SwappedFor {...swappedFor} /> } : {})}
      testID={`rack-row-${row.key}`}
    />
  );
}

// The swapped card's second line (Annie, 1 Dec): the replaced piece's photo, "Swapped in for" over
// its name, and Undo in small caps at the right.
function SwappedFor({
  name,
  image,
  onUndo,
}: {
  name: string;
  image: PieceImage | null;
  onUndo: () => void;
}) {
  const label = nameNoBrand(name, '');
  return (
    <View className="flex-row items-center gap-2.5" testID="swapped-for">
      <View className="overflow-hidden rounded-sm" style={{ width: 28, height: 34 }}>
        <Photo piece={{ id: `was-${name}`, image }} width={28} />
      </View>
      <View className="flex-1">
        <Text tone="faint" style={{ fontSize: 11 }}>
          {copy.rack.swappedIn}
        </Text>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontSizeMultiplier.name}
          style={{ fontFamily: fonts.displayRegular, fontSize: 15 }}
        >
          {label}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.rack.putBack(label)}
        onPress={onUndo}
        className="min-h-11 justify-center"
        testID="swapped-undo"
      >
        <Text
          className="uppercase underline"
          style={{ fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 2 }}
        >
          {ui.undo}
        </Text>
      </Pressable>
    </View>
  );
}

// The rack row's meta (Edit look redesign, 1 Dec): a piece to find's price, after its heart; a
// wish and her own pieces carry none (no bag, no wears on a look).
function rackMeta(row: RackRow): { text: string; label: string } | null {
  const proposal = row.proposal;
  if (!proposal || proposal.wishlisted) return null;
  const price = proposal.pricePoint?.trim() || '';
  return price ? { text: price, label: [copy.rack.notYours, price].join(' · ') } : null;
}
