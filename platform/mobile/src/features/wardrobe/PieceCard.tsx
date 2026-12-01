import type { PieceImage } from '@robes/contracts';
import { wardrobe as copy } from '@robes/copy';
import { nameWithoutBrand, pieceEyebrow } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/native';
import { shadowNative } from '@robes/tokens';
import {
  FINE_EDGE,
  fonts,
  Image,
  maxFontSizeMultiplier,
  Skeleton,
  useColor,
} from '@robes/ui-native';
import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { SwipeRow } from '@/components/SwipeRow';
import { cutoutUri, renditionUri } from '@/lib/images';

export interface CardPiece {
  id: string;
  label: string;
  category: string;
  categoryL2: string | null;
  brand: string | null;
  image: PieceImage | null;
}

export interface CardStatus {
  text: string;
  // "Never worn" and a wish's "Not yours yet" read in the warm rose.
  warm: boolean;
  // A failed read is an error, not a label: sentence case, in danger, with its icon.
  error?: boolean;
}

// The card's lines, composed by every piece row (the wardrobe, the look's rack; web twin
// cardLines in app/src/components/wardrobe/piece-card.tsx).
type LinePiece = Pick<CardPiece, 'label' | 'category' | 'categoryL2' | 'brand'>;

// "BOTTOMS · M&S", the brand in rose (Front Door design 3b, plan 2026-11-03 §1.5).
export function Eyebrow({ piece }: { piece: LinePiece }) {
  const eye = pieceEyebrow(piece);
  return (
    <Text
      numberOfLines={1}
      className="text-[10px] text-ink-faint uppercase"
      style={{ fontFamily: fonts.sansRegular, letterSpacing: 2.2 }}
    >
      {eye.category}
      {eye.brand ? <Text className="text-accent-warm"> · {eye.brand}</Text> : null}
    </Text>
  );
}

export function Name({ piece }: { piece: LinePiece }) {
  return (
    <Text
      numberOfLines={2}
      className="text-ink"
      style={{ fontFamily: fonts.display, fontSize: 19, lineHeight: 22 }}
    >
      {nameWithoutBrand(piece.label, piece.brand)}
    </Text>
  );
}

export function Status({ status }: { status: CardStatus }) {
  const danger = useColor('danger');
  if (status.error) {
    return (
      <View className="flex-row items-center gap-1.5">
        <Icon name="alert" size={14} color={danger} />
        <Text className="text-xs text-danger" style={{ fontFamily: fonts.sans }}>
          {status.text}
        </Text>
      </View>
    );
  }
  return (
    <Text
      className={`text-[10px] uppercase ${status.warm ? 'text-accent-warm' : 'text-ink-muted'}`}
      style={{ fontFamily: fonts.sansRegular, letterSpacing: 2.2 }}
    >
      {status.text}
    </Text>
  );
}

// A piece with no picture — one Robes suggested, or hers with no photo yet — stands as a hanger
// on the sunk cream, so its tile reads as a piece without a photo and never as one still loading
// (testing, 14 Nov). Web twin: components/wardrobe/piece-image.tsx NoPhoto.
export function NoPhoto({ aspect = '4:5', size = 28 }: { aspect?: '4:5' | '3:4'; size?: number }) {
  const line = useColor('warm-line');
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="w-full items-center justify-center bg-surface-sunk"
      style={{ aspectRatio: aspect === '3:4' ? 3 / 4 : 4 / 5 }}
      testID="no-photo"
    >
      <Icon name="wardrobe" size={size} color={line} />
    </View>
  );
}

// A piece's photograph at a width, or the hanger / the skeleton (also the Rack's small grid and the
// pickers' WardrobeGrid).
export function Photo({
  piece,
  width,
  aspect = '4:5',
  fit = 'cover',
}: {
  piece: Pick<CardPiece, 'id' | 'image'>;
  width: number;
  aspect?: '4:5' | '3:4';
  fit?: 'cover' | 'contain';
}) {
  // The piece cut out of her photograph, wherever one was made: whole, on white, at every size.
  // Web twin: PieceImage in components/wardrobe/piece-image.tsx.
  const cutout = cutoutUri(piece.image);
  if (cutout) {
    return (
      <Image
        source={cutout}
        alt=""
        aspect={aspect}
        contentFit="contain"
        recyclingKey={piece.id}
        testID="piece-cutout"
      />
    );
  }
  const uri = renditionUri(piece.image, width);
  // No picture at all is the hanger; a picture still being made is the skeleton.
  if (!uri && !piece.image) return <NoPhoto aspect={aspect} size={width < 80 ? 18 : 28} />;
  if (!uri) return <Skeleton width="100%" aspectRatio={aspect === '3:4' ? 3 / 4 : 4 / 5} />;
  return (
    <Image
      source={uri}
      alt=""
      aspect={aspect}
      contentFit={fit}
      blurhash={piece.image?.blurhash}
      recyclingKey={piece.id}
    />
  );
}

// The hairline star circle (32pt on a tile, 40pt on a row; 44pt to the finger): on is raised on
// the warm edge, never black.
export function StarButton({
  label,
  on,
  onToggle,
  tile = false,
}: {
  label: string;
  on: boolean;
  onToggle: () => void;
  tile?: boolean;
}) {
  const ink = useColor('ink');
  const muted = useColor('ink-muted');
  const size = tile ? 32 : 40;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? copy.card.unstar(label) : copy.card.star(label)}
      accessibilityState={{ selected: on }}
      onPress={onToggle}
      hitSlop={(44 - size) / 2}
      style={{ width: size, height: size }}
      className={`items-center justify-center rounded-pill border ${
        on ? 'border-selected-line bg-selected' : 'border-hairline bg-surface-raised'
      }`}
    >
      <Icon name="star" size={tile ? 14 : 15} color={on ? ink : muted} filled={on} />
    </Pressable>
  );
}

// What a row says at its right (Front Door canvas 3b and the Rack): an owned piece's wears behind
// a calendar ("New" before the first), a wish's price, a piece to find's price behind a bag or —
// on a look — a wish's price behind a heart. `label` is what a reader hears.
export interface RowMeta {
  icon?: 'calendar' | 'heart' | 'shop';
  text?: string;
  label: string;
}

// The row's photo, 52 × 64 on a radius 8, inset 6 from the card's left edge (Edit look redesign,
// Piece row states, 1 Dec). The card is white on a fine edge, radius 12, at least 76 tall.
const THUMB = 52;
const THUMB_HEIGHT = 64;
const ROW_HEIGHT = 76;
const TICK = 16;

// ONE piece row for every list of pieces (Front Door canvas 3b, PRD §6.1/§7.2): the Wardrobe's
// Owned and Wishlist, a look's Rack, the Shop to come. Its own lifted white card (`shadow-row`),
// the photo flush left, the category (and a look's role) in small caps, the serif name on one line
// and the brand under it, then the meta, any action and ›. `lines` carries a row's quiet extras (a
// read in progress, a swap's mark). Web twin: CardRow in app/src/components/wardrobe/piece-card.tsx.
export function CardRow({
  piece,
  role,
  maker,
  dashed = false,
  meta,
  action,
  lines,
  below,
  onOpen,
  openLabel,
  highlight = false,
  owned = false,
  swipe,
  testID,
}: {
  piece: CardPiece;
  // A look's role for the piece, after the category in the small caps.
  role?: string;
  // The line under the name; the brand unless the row says otherwise (a find's retailer).
  maker?: string;
  dashed?: boolean;
  meta?: RowMeta | null;
  action?: ReactNode;
  lines?: ReactNode;
  // A second line of the card under its face, from the text column on (a found piece's "Looks
  // like your …", Capture PRD 1c.6).
  below?: ReactNode;
  onOpen?: () => void;
  openLabel?: string;
  // A row the prompt changed: the warm fill and an ink dot at its edge.
  highlight?: boolean;
  // Hers, on a look: the sage tick on the thumbnail (Edit look redesign 1 Dec). The Wardrobe's own
  // rows are all hers and carry none.
  owned?: boolean;
  swipe?: { text?: string; label: string; onRemove: () => void };
  testID?: string;
}) {
  const faint = useColor('ink-faint');
  const onSage = useColor('surface-raised');
  const name = nameWithoutBrand(piece.label, piece.brand);
  const eye = pieceEyebrow({ ...piece, brand: null });
  const eyebrow = [eye.category, role ?? ''].filter(Boolean).join(' · ');
  const under = maker ?? piece.brand?.trim() ?? '';
  const face = (
    <View className={highlight ? 'bg-selected' : 'bg-surface-raised'}>
      <Pressable
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={openLabel ?? piece.label}
        onPress={onOpen}
        disabled={!onOpen}
        testID={testID}
        className="flex-row items-center gap-3 pr-3"
        style={{ minHeight: ROW_HEIGHT, paddingVertical: 6, paddingLeft: 6 }}
      >
        <View>
          <View
            className="justify-center overflow-hidden rounded-lg bg-surface-sunk"
            style={{ width: THUMB, height: THUMB_HEIGHT }}
          >
            {piece.image ? (
              <Photo piece={piece} width={THUMB} />
            ) : (
              <View className="flex-1 items-center justify-center">
                <Text className="text-xs text-ink-muted" style={{ fontFamily: fonts.sans }}>
                  {name.charAt(0)}
                </Text>
              </View>
            )}
          </View>
          {owned ? (
            <View
              accessibilityElementsHidden
              testID="card-owned"
              className="absolute items-center justify-center rounded-pill bg-sage"
              style={{ width: TICK, height: TICK, right: -4, bottom: -4 }}
            >
              <Icon name="check" size={10} color={onSage} />
            </View>
          ) : null}
        </View>
        <View className="flex-1 py-2.5">
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontSizeMultiplier.label}
            className="text-ink-faint uppercase"
            style={{ fontFamily: fonts.sansMedium, fontSize: 9, letterSpacing: 1.6 }}
          >
            {eyebrow}
          </Text>
          <Text
            numberOfLines={1}
            className="mt-0.5 text-ink"
            style={{ fontFamily: fonts.displayRegular, fontSize: 16, lineHeight: 20 }}
          >
            {name}
          </Text>
          {under ? (
            <Text
              numberOfLines={1}
              className="text-ink-faint"
              style={{ fontFamily: fonts.sans, fontSize: 11 }}
            >
              {under}
            </Text>
          ) : null}
          {lines}
        </View>
        {meta ? (
          <View accessible accessibilityLabel={meta.label} className="flex-row items-center gap-1">
            {meta.icon ? (
              <Icon name={meta.icon} size={12} color={faint} filled={meta.icon === 'heart'} />
            ) : null}
            {meta.text ? (
              <Text className="text-ink-faint" style={{ fontFamily: fonts.sans, fontSize: 11 }}>
                {meta.text}
              </Text>
            ) : null}
          </View>
        ) : null}
        {action}
        {onOpen ? <Icon name="forward" size={14} color={faint} /> : null}
      </Pressable>
    </View>
  );
  return (
    <View
      className={`rounded-xl bg-surface-raised ${dashed ? 'border border-dashed border-warm-line' : 'border-rule-mid'}`}
      style={dashed ? undefined : { borderWidth: FINE_EDGE }}
    >
      {highlight ? (
        <View
          accessibilityElementsHidden
          className="absolute z-10 size-2 rounded-pill bg-ink"
          style={{ left: -4, top: '50%', marginTop: -4 }}
        />
      ) : null}
      <View className="overflow-hidden rounded-xl">
        {swipe ? (
          <SwipeRow
            text={swipe.text ?? copy.card.swipeRemove}
            label={swipe.label}
            onAct={swipe.onRemove}
            className="rounded-xl"
          >
            {face}
          </SwipeRow>
        ) : (
          face
        )}
        {below ? (
          <View
            className="border-hairline"
            style={{
              marginLeft: 64,
              marginRight: 12,
              paddingTop: 9,
              paddingBottom: 10,
              borderTopWidth: FINE_EDGE,
            }}
          >
            {below}
          </View>
        ) : null}
      </View>
    </View>
  );
}

// The list of rows: 6 apart (Edit look redesign, Piece row states, 1 Dec).
export function CardRows({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View style={{ gap: 6 }} {...(testID ? { testID } : {})}>
      {children}
    </View>
  );
}

// A grid tile (beta's card): white on a hairline, the photograph on a 3:4 white mat, then the
// same three lines; the action sits on the photograph's corner.
export function CardTile({
  piece,
  status,
  action,
  onOpen,
  compact = false,
  onImage,
  photo,
  openLabel,
}: {
  piece: CardPiece;
  status: CardStatus;
  action?: ReactNode;
  onOpen?: () => void;
  // The Shop's tile: a picture that is not hers (the catalogue's own), and what its tap opens.
  photo?: ReactNode;
  openLabel?: string;
  // The Front Door's 3-up tile (PRD rev 3 §2.4): the photograph, the serif name on one line, the
  // meta; no eyebrow.
  compact?: boolean;
  // On the photograph (a wish's heart), bottom right.
  onImage?: ReactNode;
}) {
  return (
    <View className="flex-1 overflow-hidden rounded-soft border border-hairline bg-surface-raised">
      <Pressable
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={openLabel ?? piece.label}
        onPress={onOpen}
        disabled={!onOpen}
      >
        <View className={compact ? 'bg-surface-raised p-1.5' : 'bg-surface-raised p-3.5'}>
          <View className="overflow-hidden rounded-crisp">
            {photo ?? (
              <Photo piece={piece} width={compact ? 120 : 180} aspect="3:4" fit="contain" />
            )}
          </View>
          {onImage ? <View className="absolute right-2 bottom-2">{onImage}</View> : null}
        </View>
        {compact ? (
          <View className="gap-[2px] px-2 pt-1.5 pb-2.5">
            <Text
              numberOfLines={1}
              className="text-ink"
              style={{ fontFamily: fonts.displayRegular, fontSize: 15, lineHeight: 19 }}
            >
              {nameWithoutBrand(piece.label, piece.brand)}
            </Text>
            <Status status={status} />
          </View>
        ) : (
          <View className="gap-[3px] px-3 pt-2.5 pb-3">
            <Eyebrow piece={piece} />
            <Name piece={piece} />
            <Status status={status} />
          </View>
        )}
      </Pressable>
      {action ? <View className="absolute top-1.5 right-1.5">{action}</View> : null}
    </View>
  );
}

// The filled heart on a wish (PRD rev 3 §7.2): a tap lets the wish go. On a photograph it sits on
// its own white disc; on a row it stands bare in the rose, after the price (canvas 3b).
export function HeartButton({
  label,
  onPress,
  onRow = false,
}: {
  label: string;
  onPress: () => void;
  onRow?: boolean;
}) {
  const ink = useColor(onRow ? 'accent-warm' : 'ink');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={onRow ? 10 : 8}
      style={{ width: onRow ? 24 : 28, height: onRow ? 24 : 28 }}
      className={`items-center justify-center rounded-pill ${onRow ? '' : 'bg-surface-raised/90'}`}
    >
      <Icon name="heart" size={14} color={ink} filled />
    </Pressable>
  );
}

// The Wardrobe grid's tile on iOS: a tap opens the piece, a long press peeks at it with the system
// menu (Delete piece, asked first), as the Lookbook's saved card does (Annie, 17 Nov). Elsewhere it
// is the plain tile: the list's rows swipe to Delete. The web has no long press: its piece page
// keeps Delete piece.
export function HeldTile({
  piece,
  status,
  onOpen,
  onDelete,
}: {
  piece: CardPiece;
  status: CardStatus;
  onOpen: () => void;
  onDelete: () => void;
}) {
  if (Platform.OS !== 'ios')
    return <CardTile piece={piece} status={status} onOpen={onOpen} compact />;
  return (
    <Link href={`/piece/${piece.id}`} asChild>
      <Link.Trigger>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={piece.label}
          accessibilityActions={[{ name: 'delete', label: copy.card.menu.delete }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'delete') onDelete();
          }}
          className="flex-1"
          testID={`piece-tile-${piece.id}`}
        >
          <CardTile piece={piece} status={status} compact />
        </Pressable>
      </Link.Trigger>
      <Link.Preview />
      <Link.Menu>
        <Link.MenuAction icon="trash" destructive onPress={onDelete}>
          {copy.card.menu.delete}
        </Link.MenuAction>
      </Link.Menu>
    </Link>
  );
}
