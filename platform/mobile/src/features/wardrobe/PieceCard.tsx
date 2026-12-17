import type { Piece, PieceImage, Wish } from '@robes/contracts';
import { wardrobe as copy } from '@robes/copy';
import { formatPrice, nameWithoutBrand, pieceEyebrow } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/native';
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
import { localPreview } from '@/lib/local-previews';
import { useStarPiece } from './pieces';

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
  // A failed read is an error, not a label: sentence case, in danger, with its icon.
  error?: boolean;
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
      className="text-[10px] text-ink-muted uppercase"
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
  // The photo she just picked stands in until its renditions land.
  const uri = renditionUri(piece.image, width) ?? localPreview(piece.image?.assetId);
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
            maxFontSizeMultiplier={maxFontSizeMultiplier.name}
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
              paddingHorizontal: 12,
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

// A tile's last line: an owned piece's wears behind the calendar ("New" before the first), a wish's
// or a Shop piece's price. `label` is what a reader hears where the text is a bare number.
export interface TileDetail {
  icon?: 'calendar';
  text: string;
  label?: string;
  // A failed read is an error, not a label: in danger, with its icon.
  error?: boolean;
}

// Her piece's last line: the calendar and its wears, "New" before the first, or how its read
// stands.
export function pieceDetail(piece: Piece): TileDetail {
  if (piece.status === 'reading') return { text: copy.reading };
  if (piece.status === 'failed') return { text: copy.noPieceFound, error: true };
  return piece.wearCount > 0
    ? { icon: 'calendar', text: String(piece.wearCount), label: copy.card.worn(piece.wearCount) }
    : { text: copy.card.new, label: copy.card.neverWorn };
}

// A wish's last line: its price, or that it is not hers yet.
export function wishDetail(wish: Pick<Wish, 'price' | 'currency'>): TileDetail {
  return { text: formatPrice(wish.price, wish.currency) ?? copy.card.notYours(null) };
}

// The toggle's hit area, right of the tile's text and clear of the photograph.
const TOGGLE_WIDTH = 34;
const TOGGLE_HEIGHT = 44;

// The tile's one toggle (Piece card design, 2 Dec): a 15pt glyph in a 34 × 44 target beside the
// text, never on the photograph. The star is the Hero Rack; the heart is her wishlist, full in the
// rose once the piece is on it. Web twin: TileToggle in app/src/components/wardrobe/piece-card.tsx.
export function TileToggle({
  icon,
  on,
  label,
  onPress,
  testID,
}: {
  icon: 'heart' | 'star';
  on: boolean;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const ink = useColor('ink');
  const rose = useColor('accent-warm');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      testID={testID}
      className="items-center justify-center"
      style={{ width: TOGGLE_WIDTH, height: TOGGLE_HEIGHT }}
    >
      <Icon name={icon} size={15} color={on && icon === 'heart' ? rose : ink} filled={on} />
    </Pressable>
  );
}

// The star on her piece's tile: a favourite, said in its toast (useStarPiece).
export function PieceStar({ piece }: { piece: Piece }) {
  const star = useStarPiece();
  const on = piece.heroPosition !== null;
  return (
    <TileToggle
      icon="star"
      on={on}
      label={on ? copy.card.unstar(piece.label) : copy.card.star(piece.label)}
      onPress={() => star(piece)}
    />
  );
}

// The star in a picker (sheet taps brief, 9 Dec): a favourite can't be changed there, so only a
// favourite shows it, filled and still; any other piece shows nothing rather than a star that
// does nothing. Web twin: FavouriteMark in app/src/components/wardrobe/piece-card.tsx.
export function FavouriteMark({ piece }: { piece: Piece }) {
  const ink = useColor('ink');
  if (piece.heroPosition === null) return null;
  return (
    <View
      accessible
      accessibilityLabel={copy.card.favourite(piece.label)}
      className="items-center justify-center"
      style={{ width: TOGGLE_WIDTH, height: TOGGLE_HEIGHT }}
    >
      <Icon name="star" size={15} color={ink} filled />
    </View>
  );
}

// The picker's tick on a tile's photograph: a 20pt circle top right, the warm fill on the warm
// edge once ticked.
function TileTick({ on }: { on: boolean }) {
  const ink = useColor('ink');
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`absolute size-5 items-center justify-center rounded-pill border ${
        on ? 'border-selected-line bg-selected' : 'border-surface-raised bg-surface-raised/70'
      }`}
      style={{ top: 6, right: 6 }}
    >
      {on ? <Icon name="check" size={11} color={ink} /> : null}
    </View>
  );
}

// ONE tile for every grid of pieces (Piece card design, 2 Dec): the Wardrobe's Owned, the Wishlist,
// the Shop and the picker's SHOP tab, two across on a phone. White on a hairline, radius 12; the
// photograph 3:4 on white, inset 6; then the brand in the rose, the serif name on one line and one
// detail line, with the toggle at their right, outside the photograph. The photograph and the text
// open the piece; the toggle acts. In a picker (`pick`) the photograph and the words are the pick
// instead, and the photograph carries the tick (sheet taps brief, 9 Dec: a tap on the words did
// nothing). The tile is its own cell: half the row, 4 from its neighbours. Web twin:
// CardTile in app/src/components/wardrobe/piece-card.tsx.
export function CardTile({
  piece,
  detail,
  toggle,
  onOpen,
  openLabel,
  photo,
  pick,
  frame,
}: {
  piece: CardPiece;
  detail: TileDetail;
  toggle?: ReactNode;
  onOpen?: () => void;
  openLabel?: string;
  // A picture that is not hers (the catalogue's own), in the photograph's place.
  photo?: ReactNode;
  // The picker's tile: the photograph and the words tick the piece and nothing opens.
  pick?: { on: boolean; label: string; onToggle: () => void; testID?: string };
  // The photograph's own pressable, where the tile's tap is the system's (HeldTile's preview).
  frame?: (picture: ReactNode) => ReactNode;
}) {
  const danger = useColor('danger');
  const muted = useColor('ink-muted');
  const brand = piece.brand?.trim();
  const picture = (
    <View className="overflow-hidden rounded-crisp bg-surface-raised">
      {photo ?? <Photo piece={piece} width={180} aspect="3:4" fit="contain" />}
      {pick ? <TileTick on={pick.on} /> : null}
    </View>
  );
  return (
    <View style={{ width: '50%', padding: 4 }}>
      <View
        className={`flex-1 overflow-hidden rounded-xl border bg-surface-raised ${
          pick?.on ? 'border-selected-line' : 'border-hairline'
        }`}
      >
        <View style={{ paddingHorizontal: 6, paddingTop: 6 }}>
          {frame ? (
            frame(picture)
          ) : pick ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={pick.label}
              accessibilityState={{ checked: pick.on }}
              onPress={pick.onToggle}
              testID={pick.testID}
            >
              {picture}
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole={onOpen ? 'button' : undefined}
              accessibilityLabel={openLabel ?? piece.label}
              onPress={onOpen}
              disabled={!onOpen}
            >
              {picture}
            </Pressable>
          )}
        </View>
        <View className="flex-row items-start" style={{ paddingLeft: 10 }}>
          {/* The words do what the photograph does (open, or tick in a picker); a reader has the
              photograph's button. */}
          <Pressable
            accessible={false}
            onPress={pick ? pick.onToggle : onOpen}
            disabled={!pick && !onOpen}
            className="min-w-0 flex-1"
            style={{ paddingTop: 8, paddingBottom: 10, gap: 2, paddingRight: toggle ? 0 : 10 }}
          >
            {brand ? (
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={maxFontSizeMultiplier.label}
                className="text-accent-warm uppercase"
                style={{ fontFamily: fonts.sansMedium, fontSize: 9, letterSpacing: 1.6 }}
              >
                {brand}
              </Text>
            ) : null}
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={maxFontSizeMultiplier.name}
              className="text-ink"
              style={{ fontFamily: fonts.displayRegular, fontSize: 16, lineHeight: 19 }}
            >
              {nameWithoutBrand(piece.label, piece.brand)}
            </Text>
            <View
              accessible
              accessibilityLabel={detail.label ?? detail.text}
              className="flex-row items-center"
              style={{ gap: 5 }}
            >
              {detail.error ? (
                <Icon name="alert" size={11} color={danger} />
              ) : detail.icon ? (
                <Icon name={detail.icon} size={11} color={muted} />
              ) : null}
              <Text
                numberOfLines={1}
                className={`shrink ${detail.error ? 'text-danger' : 'text-ink-muted'}`}
                style={{ fontFamily: fonts.sansRegular, fontSize: 11, lineHeight: 15 }}
              >
                {detail.text}
              </Text>
            </View>
          </Pressable>
          {toggle}
        </View>
      </View>
    </View>
  );
}

// The filled heart on a wish's row (canvas 3b): bare in the rose, after the price; a tap lets the
// wish go. A tile's heart is TileToggle.
export function HeartButton({ label, onPress }: { label: string; onPress: () => void }) {
  const rose = useColor('accent-warm');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      style={{ width: 24, height: 24 }}
      className="items-center justify-center rounded-pill"
    >
      <Icon name="heart" size={14} color={rose} filled />
    </Pressable>
  );
}

// The Wardrobe grid's tile: its photograph and words open the piece and its star is the Hero Rack.
// On iOS a long press on the photograph peeks at the piece with the system menu (Delete piece,
// asked first), as the Lookbook's saved card does (Annie, 17 Nov). Elsewhere it is the plain tile:
// the list's rows swipe to Delete. The web has no long press: its piece page keeps Delete piece.
export function HeldTile({
  piece,
  detail,
  toggle,
  onOpen,
  onDelete,
}: {
  piece: CardPiece;
  detail: TileDetail;
  toggle?: ReactNode;
  onOpen: () => void;
  onDelete: () => void;
}) {
  if (Platform.OS !== 'ios')
    return <CardTile piece={piece} detail={detail} toggle={toggle} onOpen={onOpen} />;
  return (
    <CardTile
      piece={piece}
      detail={detail}
      toggle={toggle}
      onOpen={onOpen}
      frame={(picture) => (
        <Link href={`/piece/${piece.id}`} asChild>
          <Link.Trigger>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={piece.label}
              accessibilityActions={[{ name: 'delete', label: copy.card.menu.delete }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === 'delete') onDelete();
              }}
              testID={`piece-tile-${piece.id}`}
            >
              {picture}
            </Pressable>
          </Link.Trigger>
          <Link.Preview />
          <Link.Menu>
            <Link.MenuAction icon="trash" destructive onPress={onDelete}>
              {copy.card.menu.delete}
            </Link.MenuAction>
          </Link.Menu>
        </Link>
      )}
    />
  );
}
