import type { PieceImage } from '@robes/contracts';
import { lookbook as copy } from '@robes/copy';
import { nameNoBrand, type RackRow, type RowNote, theName } from '@robes/core/looks';
import { Icon } from '@robes/icons/native';
import { FINE_EDGE, Text, useColor } from '@robes/ui-native';
import { Pressable, View } from 'react-native';
import { CardRow, Photo } from '@/features/wardrobe/PieceCard';

export type RowMark = RowNote | { kind: 'added' };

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

const PILL_THUMB = 16;

// The Swapped pill under a piece a change swapped in (docked prompt PRD T3): a faded round
// thumbnail of the piece it replaced, an arrow, then "Swapped"; the full line is its label.
// Web twin: rack-row.tsx SwappedPill.
function SwappedPill({ name, image }: { name: string; image: PieceImage | null | undefined }) {
  const ink = useColor('ink');
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={copy.rack.swappedFor(theName(name))}
      testID="swapped-pill"
      className="flex-row items-center self-start rounded-pill bg-surface-sunk"
      style={{ gap: 4, paddingVertical: 2, paddingLeft: 2, paddingRight: 8 }}
    >
      <View
        className="overflow-hidden rounded-full"
        style={{ width: PILL_THUMB, height: PILL_THUMB, opacity: 0.5 }}
      >
        <Photo piece={{ id: `was-${name}`, image: image ?? null }} width={PILL_THUMB} />
      </View>
      <Icon name="forward" size={9} color={ink} />
      {/* Full ink: 11px on the sunk fill needs it for 4.5:1. */}
      <Text style={{ fontSize: 11 }}>{copy.rack.swapped}</Text>
    </View>
  );
}

// One piece on a look's rack: the shared piece row (CardRow) with the look's own say (Edit look
// redesign, Piece row states, 1 Dec). Status is carried by the card: her piece sits on a solid
// edge with the sage tick, the swap hanger and ›; a wish on a solid edge with its filled rose
// heart and ›; a piece to find (a Shop piece) on a dashed edge with its heart, price and ›. A
// swipe left takes it off this look (`onRemove`; Undo lives in the toast). A tap opens the piece.
// A row the prompt changed reads warm with an ink dot at its edge. Web twin: rack-row.tsx.
export function RackRowCard({
  row,
  image,
  mark,
  styled,
  onOpen,
  onSwap,
  onWish,
  onRemove,
  wasImage,
}: {
  row: RackRow;
  image?: PieceImage | null;
  // The photograph of the piece a change swapped out, for the Swapped pill (docked prompt T3).
  wasImage?: PieceImage | null;
  mark?: RowMark | null;
  styled?: string | null;
  onOpen?: () => void;
  onSwap?: () => void;
  onWish?: () => void;
  onRemove?: () => void;
}) {
  const brand = row.brand?.trim() || '';
  const name = nameNoBrand(row.name, brand);
  const proposal = row.proposal;
  const meta = rackMeta(row);
  // A swapped piece shows the Swapped pill instead (docked prompt PRD T3).
  const markText =
    mark?.kind === 'back' ? copy.rack.backIn : mark?.kind === 'added' ? copy.rack.added : null;
  const changed = mark?.kind === 'was' || mark?.kind === 'back' || mark?.kind === 'added';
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
        markText || styled || mark?.kind === 'was' ? (
          <>
            {mark?.kind === 'was' ? <SwappedPill name={mark.name} image={wasImage} /> : null}
            {markText ? (
              <Text numberOfLines={1} tone="muted" style={{ fontSize: 11 }}>
                {markText}
              </Text>
            ) : null}
            {styled ? (
              <Text numberOfLines={1} tone="muted" italic style={{ fontSize: 11 }}>
                {styled}
              </Text>
            ) : null}
          </>
        ) : null
      }
      {...(onOpen ? { onOpen } : {})}
      openLabel={copy.rack.open(name)}
      highlight={changed}
      {...(onRemove ? { swipe: { label: copy.rack.remove(name), onRemove } } : {})}
      testID={`rack-row-${row.key}`}
    />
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
