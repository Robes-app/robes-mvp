import type { Look } from '@robes/contracts';
import { lookbook } from '@robes/copy';
import { sheetL1For } from '@robes/core';
import { foundKeys, type RackRow } from '@robes/core/looks';
import { shopAsk } from '@robes/core/shop';
import { Icon, type IconName } from '@robes/icons/native';
import {
  Button,
  ErrorText,
  FINE_EDGE,
  fonts,
  Image,
  Sheet,
  Text,
  useColor,
} from '@robes/ui-native';
import { type ReactNode, useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Pressable, Text as RNText, View } from 'react-native';
import { CardRow } from '@/features/wardrobe/PieceCard';
import { pieceSource, renditionUri } from '@/lib/images';
import { localPhoto } from '@/lib/local-photos';
import type { CaptureRack } from './capture-rack';

const copy = lookbook.draftLook.capture;

const sheetOf = (row: Pick<RackRow, 'category' | 'categoryL2'>) =>
  (row.categoryL2 && sheetL1For(row.categoryL2)) || row.category;

// What the Shop's box is filled with for a piece to find (Shop this piece): its colour, name,
// category and brand, as the look knows them.
export const shopAskOf = (row: RackRow): string =>
  shopAsk({
    name: row.name,
    colour: row.proposal?.color,
    category: sheetOf(row),
    brand: row.brand,
  });

// A found row's action: a 30pt white disc on a fine edge in a 40 × 44 target (Edit look redesign,
// Piece row states, 1 Dec); the label is its accessible name. `tone` sunk: Looks like your…'s tick.
function RowDisc({
  icon,
  label,
  tone = 'raised',
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  tone?: 'raised' | 'sunk';
  onPress: () => void;
  testID?: string;
}) {
  const ink = useColor(icon === 'close' ? 'ink-muted' : 'ink');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      className="items-center justify-center"
      style={{ width: 40, height: 44 }}
    >
      <View
        className={`items-center justify-center rounded-pill ${tone === 'sunk' ? 'bg-surface-sunk' : 'border-rule-mid bg-surface-raised'}`}
        style={{ width: 30, height: 30, ...(tone === 'raised' ? { borderWidth: FINE_EDGE } : {}) }}
      >
        <Icon name={icon} size={icon === 'close' ? 11 : 15} color={ink} />
      </View>
    </Pressable>
  );
}

// The Rack's heading on a look from her photograph: the serif title, and what Robes is doing.
function Head({ status }: { status?: string }) {
  return (
    <View className="h-7 flex-row items-center gap-2">
      <Text
        accessibilityRole="header"
        className="flex-1 text-ink-faint"
        style={{ fontFamily: fonts.displayRegular, fontSize: 17, letterSpacing: 0.16 }}
      >
        {lookbook.draftLook.rack}
      </Text>
      {status ? (
        <RNText
          accessibilityLiveRegion="polite"
          className="text-ink-faint"
          style={{ fontFamily: fonts.sans, fontSize: 12 }}
        >
          {status}
        </RNText>
      ) : null}
    </View>
  );
}

// A piece found in her photograph, not filed yet (Edit look redesign, Piece row states, 1 Dec): a
// dashed card (it needs her action), the crop, category, name, and its brand or "From your photo".
// Its one action, the hanger +, opens the found-piece sheet (03a); there is no chevron until it is
// hers. A swipe takes it off the look (Undo in the toast). Where Robes spots a likely piece of hers,
// "Looks like your …" sits on a second line with × (not mine) and the tick (link it). Web twin:
// components/looks/capture-rack.tsx.
export function CaptureRow({
  row,
  capture,
  onFile,
  onRemove,
  adding,
}: {
  row: RackRow;
  capture: CaptureRack;
  onFile: () => void;
  onRemove: () => void;
  // Being filed from the sheet, before the server answers (Annie, 1 Dec: it felt like nothing
  // happened): its line says so and the hanger + turns to a spinner.
  adding?: string | null;
}) {
  const hers = capture.suggested(row);
  const { uri: hersUri, fit: hersFit } = pieceSource(hers?.image, 28);
  return (
    <CardRow
      testID={`capture-row-${row.key}`}
      piece={{
        id: row.key,
        label: row.name,
        category: row.category,
        categoryL2: row.categoryL2 ?? null,
        brand: null,
        image: capture.image(row),
      }}
      maker={adding ?? (row.brand?.trim() || copy.row.fromPhoto)}
      dashed
      action={
        adding ? (
          <View
            className="items-center justify-center"
            style={{ width: 40, height: 44 }}
            testID={`capture-adding-${row.key}`}
          >
            <ActivityIndicator />
          </View>
        ) : (
          <RowDisc
            icon="hangerPlus"
            label={copy.row.file(row.name)}
            onPress={onFile}
            testID={`capture-file-${row.key}`}
          />
        )
      }
      swipe={{ label: lookbook.rack.remove(row.name), onRemove }}
      below={
        hers ? (
          <View className="flex-row items-center gap-2.5" testID={`capture-looks-like-${row.key}`}>
            <View
              className="overflow-hidden bg-surface-sunk"
              style={{ width: 28, height: 34, borderRadius: 2 }}
            >
              {hersUri ? (
                <Image source={hersUri} alt="" aspect="4:5" contentFit="cover" {...hersFit} />
              ) : null}
            </View>
            <View className="flex-1">
              <RNText className="text-ink-faint" style={{ fontFamily: fonts.sans, fontSize: 11 }}>
                {copy.row.looksLike}
              </RNText>
              <RNText
                numberOfLines={1}
                className="text-ink"
                style={{ fontFamily: fonts.displayRegular, fontSize: 15 }}
              >
                {hers.label}
              </RNText>
            </View>
            <RowDisc
              icon="close"
              label={copy.row.notMine(hers.label)}
              onPress={() => capture.dismiss(row.key, hers.id)}
              testID={`capture-not-mine-${row.key}`}
            />
            <RowDisc
              icon="check"
              tone="sunk"
              label={copy.row.isMine(hers.label)}
              onPress={() => capture.match(row.key, hers, 'suggested')}
              testID={`capture-quick-match-${row.key}`}
            />
          </View>
        ) : null
      }
    />
  );
}

// 03a, the found-piece sheet (Edit look redesign, 1 Dec; Piece drawer design, 2 Dec): over the
// dimmed look, the piece's crop on a dashed edge, "{Category} · to find" and its name, then its
// choices as 64-high rows — Add to wardrobe, Add to wishlist, Shop this piece (only while the Shop
// is open: `onShop`), Swap for one of mine. Shop this piece opens the picker as a swap for the
// row, on SHOP, with the piece described in the box and not yet sent (`shopAskOf`). A tap outside
// or a swipe down closes it with nothing changed.
// Web twin: FoundSheet in components/looks/capture-rack.tsx.
export function FoundSheet({
  row,
  capture,
  onClose,
  onWardrobe,
  onWishlist,
  onShop,
  onSwap,
}: {
  row: RackRow | null;
  capture: CaptureRack;
  onClose: () => void;
  onWardrobe: (row: RackRow) => void;
  onWishlist: (row: RackRow) => void;
  // The Shop is open: Shop this piece.
  onShop?: (row: RackRow) => void;
  onSwap: (row: RackRow) => void;
}) {
  // The last row stays drawn while the sheet slides away.
  const last = useRef<RackRow | null>(null);
  if (row) last.current = row;
  const shown = row ?? last.current;
  const then = (act: (r: RackRow) => void) => () => {
    if (!shown) return;
    onClose();
    act(shown);
  };
  const { uri, fit } = pieceSource(shown ? capture.image(shown) : null, 44);
  return (
    <Sheet
      open={row !== null}
      onClose={onClose}
      floating
      testID="found-sheet"
      {...(shown
        ? {
            title: shown.name,
            eyebrow: copy.sheet.toFind(sheetOf(shown)),
            media: (
              <View
                className="overflow-hidden rounded-lg border border-warm-line border-dashed bg-surface-sunk"
                style={{ width: 44, height: 54 }}
              >
                {uri ? (
                  <Image source={uri} alt="" aspect="4:5" contentFit="cover" {...fit} />
                ) : null}
              </View>
            ),
          }
        : {})}
      eyebrowTone="faint"
      tallRows
      rows={[
        {
          icon: 'hangerPlus',
          label: copy.sheet.wardrobe,
          onPress: then(onWardrobe),
          testID: 'found-wardrobe',
        },
        {
          icon: 'heart',
          label: copy.sheet.wishlist,
          onPress: then(onWishlist),
          testID: 'found-wishlist',
        },
        ...(onShop
          ? [
              {
                icon: 'shop' as const,
                label: copy.sheet.shop,
                onPress: then(onShop),
                testID: 'found-shop',
              },
            ]
          : []),
        { icon: 'wardrobe', label: copy.sheet.swap, onPress: then(onSwap), testID: 'found-swap' },
      ]}
    />
  );
}

// 01, Find the pieces (Edit look redesign, 1 Dec): one dashed card under the tabs — her photo with
// a hanger on it, From your photo, Find the pieces, "Optional · you can do this later", and a
// chevron disc. A tap starts the read; she can leave at any time and the look keeps her photo.
// Web twin: FindCard in components/looks/capture-rack.tsx.
function FindCard({ look, onPress }: { look: Look; onPress: () => void }) {
  const ink = useColor('ink');
  const uri = renditionUri(look.photo, 52) ?? (look.photo ? localPhoto(look.photo.assetId) : null);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy.card.title}
      accessibilityHint={copy.card.later}
      onPress={onPress}
      testID="capture-find"
      className="flex-row items-center gap-3 rounded-xl border border-warm-line border-dashed bg-surface-raised pr-3"
      style={{ minHeight: 76, paddingVertical: 6, paddingLeft: 6 }}
    >
      <View
        className="items-center justify-center overflow-hidden rounded-lg bg-surface-sunk"
        style={{ width: 52, height: 64 }}
      >
        {uri ? (
          <Image source={uri} alt="" aspect="4:5" contentFit="cover" className="absolute inset-0" />
        ) : null}
        <View
          className="items-center justify-center rounded-pill bg-surface-raised"
          style={{ width: 26, height: 26 }}
        >
          <Icon name="wardrobe" size={14} color={ink} />
        </View>
      </View>
      <View className="flex-1 py-1.5">
        <RNText
          className="text-ink-faint uppercase"
          style={{ fontFamily: fonts.sansMedium, fontSize: 8.5, letterSpacing: 1.5 }}
        >
          {copy.card.eyebrow}
        </RNText>
        <RNText className="text-ink" style={{ fontFamily: fonts.displayRegular, fontSize: 17 }}>
          {copy.card.title}
        </RNText>
        <RNText className="text-ink-faint" style={{ fontFamily: fonts.sans, fontSize: 11 }}>
          {copy.card.later}
        </RNText>
      </View>
      <View
        className="items-center justify-center rounded-pill border-rule-mid bg-surface-raised"
        style={{ width: 30, height: 30, borderWidth: FINE_EDGE }}
      >
        <Icon name="forward" size={13} color={ink} />
      </View>
    </Pressable>
  );
}

// One loading row while Robes reads the photo (Edit look redesign 02): a found piece's dashed card,
// breathing. Once the read has found the piece it names it ("Cream fringe knit"), its thumbnail
// still breathing while the crop is cut; until then two bars. Web twin: FindingRow in
// components/looks/capture-rack.tsx.
function FindingRow({
  width,
  delay,
  piece,
}: {
  width: `${number}%`;
  delay: number;
  piece?: { label: string; category: string };
}) {
  const opacity = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, delay, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [delay, opacity]);
  return (
    <View
      className="flex-row items-center gap-3 rounded-xl border border-warm-line border-dashed bg-surface-raised"
      style={{ minHeight: 76, paddingVertical: 6, paddingLeft: 6 }}
      testID={piece ? 'capture-finding-named' : 'capture-finding-row'}
    >
      <Animated.View
        className="rounded-lg bg-surface-sunk"
        style={{ width: 52, height: 64, opacity }}
      />
      {piece ? (
        <View className="flex-1">
          <RNText
            className="text-ink-faint uppercase"
            style={{ fontFamily: fonts.sansMedium, fontSize: 8.5, letterSpacing: 1.5 }}
          >
            {piece.category}
          </RNText>
          <RNText
            numberOfLines={1}
            className="text-ink"
            style={{ fontFamily: fonts.displayRegular, fontSize: 17 }}
          >
            {piece.label}
          </RNText>
        </View>
      ) : (
        <Animated.View className="flex-1" style={{ gap: 9, opacity }}>
          <View className="bg-surface-sunk" style={{ width: 44, height: 7, borderRadius: 2 }} />
          <View className="bg-surface-sunk" style={{ width, height: 11, borderRadius: 2 }} />
        </Animated.View>
      )}
    </View>
  );
}

// The loading rows while Robes finds a look's pieces: three bare rows, then one per piece as it is
// named. Find the pieces in her photograph and a draft from her words both wait on these (Annie,
// 2 Dec). Web twin: FindingRows in components/looks/capture-rack.tsx.
export function FindingRows({
  pieces,
}: {
  pieces: readonly { label: string; category: string }[];
}) {
  return pieces.length ? (
    <View className="gap-1.5" accessibilityLiveRegion="polite" testID="finding-rows">
      {foundKeys(pieces).map(({ key, piece }, i) => (
        <FindingRow key={key} width="50%" delay={i * 180} piece={piece} />
      ))}
    </View>
  ) : (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="gap-1.5"
      testID="finding-rows"
    >
      <FindingRow width="58%" delay={0} />
      <FindingRow width="44%" delay={180} />
      <FindingRow width="52%" delay={360} />
    </View>
  );
}

// The Pieces tab of a look from her photograph (Capture PRD 1c.3–1c.6; canvas 1c): the dashed
// Find the pieces card with "Skip, keep just the photo", the skeleton rows while Robes reads, the
// rack once it has, and the photo kept when there is nothing left on it. `children` are the rows.
export function CapturePieces({
  look,
  capture,
  children,
}: {
  look: Look;
  capture: CaptureRack;
  children: ReactNode;
}) {
  const { stage } = capture;
  const card = () => <FindCard look={look} onPress={capture.find} />;
  return (
    <View className="gap-2.5 pt-2" testID={`capture-rack-${stage}`}>
      <Head {...(stage === 'finding' ? { status: copy.finding } : {})} />
      {stage === 'ask' || stage === 'photo' ? card() : null}
      {stage === 'finding' ? <FindingRows pieces={capture.finding} /> : null}
      {stage === 'failed' ? (
        <>
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-1">
              <ErrorText>{capture.nothing ? copy.nothing : copy.failed}</ErrorText>
            </View>
            <Button variant="outline" onPress={capture.find} testID="capture-retry">
              {copy.retry}
            </Button>
          </View>
          {card()}
        </>
      ) : null}
      {stage === 'rack' ? <View className="gap-2.5">{children}</View> : null}
      {stage === 'clear' ? (
        <View
          className="rounded-card border-rule-mid bg-surface-raised"
          style={{ borderWidth: FINE_EDGE, paddingHorizontal: 20, paddingVertical: 18 }}
        >
          <RNText
            className="text-ink-muted"
            style={{ fontFamily: fonts.sans, fontSize: 13, lineHeight: 19.5 }}
          >
            {copy.clear}
          </RNText>
        </View>
      ) : null}
    </View>
  );
}
