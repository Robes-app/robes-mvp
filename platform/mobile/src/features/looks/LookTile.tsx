import type { Look } from '@robes/contracts';
import { Icon, type IconName } from '@robes/icons/native';
import {
  ASPECTS,
  type Aspect,
  Card,
  Eyebrow,
  fonts,
  Image,
  maxFontSizeMultiplier,
  Skeleton,
  useColor,
} from '@robes/ui-native';
import type { ReactNode } from 'react';
import { Text as RNText, View } from 'react-native';
import { renditionUri } from '@/lib/images';
import { localPhoto } from '@/lib/local-photos';

// The look's picture: Robes' frame or her render, else her first piece.
export function lookHero(look: Look) {
  return look.image ?? look.pieces.find((p) => p.piece.image)?.piece.image ?? null;
}

// Just the photograph, at whatever width the surface gives it (a tile, a 34pt avatar in a row),
// in the surface's shape: 3:4 in the Lookbook grid and on a day (beta), 4:5 elsewhere. A look is
// a person head to toe, and a phone photo is taller than the frame: the crop keeps the head and
// takes more from the feet (Home cut her hair off, 17 Nov). Twin: app look-image.tsx.
export const PERSON_CROP = { top: '20%', left: '50%' } as const;
export function LookPhoto({
  look,
  width,
  aspect = '4:5',
}: {
  look: Look;
  width?: number;
  aspect?: Aspect;
}) {
  const image = lookHero(look);
  // Her photograph, just taken, shows from the phone until its renditions are made.
  const uri = renditionUri(image, width ?? 180) ?? (image ? localPhoto(image.assetId) : null);
  return uri ? (
    <Image
      source={uri}
      alt=""
      aspect={aspect}
      blurhash={image?.blurhash}
      contentPosition={PERSON_CROP}
      recyclingKey={look.id}
    />
  ) : (
    <Skeleton width="100%" aspectRatio={ASPECTS[aspect]} />
  );
}

export interface LookTileProps {
  look: Look;
  // The photograph's shape on this surface (twin: look-tile.tsx).
  aspect?: Aspect;
  onPress?: () => void;
  label?: string;
  eyebrow?: string;
  // Rose marks Robes' hand or something unfinished (Draft); the default is faint.
  eyebrowTone?: 'faint' | 'warm';
  // A small warm chip at the eyebrow's right: Worn ✓ on a day she wore it.
  badge?: string | null;
  meta?: string;
  // Robes' signature in place of the meta: the sparkle and "Suggested by Robes" in rose small
  // caps (design "Suggested looks", 23 Nov). Web twin: look-tile.tsx.
  signed?: string;
  // A glyph before the meta (the Lookbook card's calendar, PRD rev 3 §2.4) and a small mark at
  // the card's bottom right (the bag on a look with pieces to find), each named for a reader.
  metaIcon?: IconName;
  mark?: { icon: IconName; label: string } | null;
  // The look's first tag, a small chip between the title and the meta (Look redline 27 Oct).
  tag?: string | null;
  name?: string;
  italic?: boolean;
  width?: number;
  selected?: boolean;
  disabled?: boolean;
  dashed?: boolean;
  dimmed?: boolean;
  // On the photograph (a diary door, a mark, the scan line) and in the corner (✕, ↻).
  onImage?: ReactNode;
  corner?: ReactNode;
  // The look on home's day (Felix 3k, twin of look-tile.tsx): the photograph alone on the tile
  // radius, no frame and no words — its name stands under the discs.
  variant?: 'card' | 'ootd';
  className?: string;
  testID?: string;
}

// ONE look card, every surface — the native twin of the web's LookTile: the photograph and what
// the look is held in one frame. Give it an eyebrow and a meta line; never redraw the anatomy.
export function LookTile({
  look,
  aspect = '4:5',
  onPress,
  label,
  eyebrow,
  eyebrowTone = 'faint',
  badge,
  meta,
  signed,
  metaIcon,
  mark,
  tag,
  name,
  italic = false,
  width,
  selected = false,
  disabled = false,
  dashed = false,
  dimmed = false,
  onImage,
  corner,
  variant = 'card',
  className,
  testID,
}: LookTileProps) {
  const title = name ?? look.name;
  const ootd = variant === 'ootd';
  const muted = useColor('ink-muted');
  const rose = useColor('accent-warm');
  // Beta's card: white on a hairline (Card), the dashed draft on the fine rule-mid edge.
  const frame = [
    dashed ? 'border-dashed border-rule-mid bg-transparent p-[6px]' : '',
    ootd ? 'rounded-tile bg-surface-sunk' : '',
    // A pick is warm, never black (root CLAUDE.md): the warm fill on the warm edge.
    selected ? 'border-selected-line bg-selected' : '',
    dimmed ? 'opacity-60' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <View style={width ? { width } : undefined} className="relative">
      <Card
        className={frame}
        testID={testID}
        {...(onPress ? { onPress } : {})}
        disabled={disabled}
        edge={!ootd}
        accessibilityLabel={label ?? title}
        {...(selected || disabled ? { accessibilityState: { selected, disabled } } : {})}
      >
        <View className={dashed ? 'overflow-hidden rounded-sm' : undefined}>
          <LookPhoto look={look} width={width} aspect={aspect} />
          {onImage}
        </View>
        {ootd ? null : (
          <View className={dashed ? 'gap-px px-1 pt-2 pb-1' : 'gap-[2px] px-3 pt-[10px] pb-3'}>
            {eyebrow || badge ? (
              <View className="flex-row items-center justify-between gap-2">
                <Eyebrow
                  numberOfLines={1}
                  className={`flex-1 ${eyebrowTone === 'warm' ? 'text-accent-warm' : ''}`}
                  style={{ fontSize: dashed ? 10 : 11 }}
                >
                  {eyebrow ?? ''}
                </Eyebrow>
                {badge ? (
                  <View className="rounded-pill border border-selected-line bg-selected px-2 py-px">
                    <RNText
                      maxFontSizeMultiplier={maxFontSizeMultiplier.label}
                      className="text-ink"
                      style={{ fontFamily: fonts.sans, fontSize: 10 }}
                    >
                      {badge}
                    </RNText>
                  </View>
                ) : null}
              </View>
            ) : null}
            <RNText
              numberOfLines={1}
              maxFontSizeMultiplier={maxFontSizeMultiplier.heading}
              className="text-ink"
              style={{
                fontFamily: italic ? fonts.displayItalic : fonts.display,
                // Small enough for Robes' names to read whole, two tiles across (Annie, 3 Dec).
                fontSize: dashed ? 15 : 16,
                lineHeight: dashed ? 19 : 20,
              }}
            >
              {title}
            </RNText>
            {tag ? (
              <View className="mt-1 mb-0.5 self-start rounded-pill border border-hairline bg-surface px-2 py-0.5">
                <RNText
                  numberOfLines={1}
                  maxFontSizeMultiplier={maxFontSizeMultiplier.label}
                  className="text-ink-muted"
                  style={{ fontFamily: fonts.sans, fontSize: 10 }}
                >
                  {tag}
                </RNText>
              </View>
            ) : null}
            {signed ? (
              <View className="mt-1 flex-row items-center gap-1.5">
                <Icon name="looks" size={11} color={rose} />
                <RNText
                  numberOfLines={1}
                  maxFontSizeMultiplier={maxFontSizeMultiplier.label}
                  className="min-w-0 flex-1 uppercase text-accent-warm"
                  style={{ fontFamily: fonts.sansMedium, fontSize: 9, letterSpacing: 1.4 }}
                >
                  {signed}
                </RNText>
              </View>
            ) : null}
            {meta ? (
              <View className="flex-row items-center gap-1.5">
                {metaIcon ? <Icon name={metaIcon} size={11} color={muted} /> : null}
                <RNText
                  numberOfLines={1}
                  maxFontSizeMultiplier={maxFontSizeMultiplier.label}
                  className="min-w-0 flex-1 text-ink-muted"
                  style={{ fontFamily: fonts.sans, fontSize: 11 }}
                >
                  {meta}
                </RNText>
                {mark ? <Icon name={mark.icon} size={12} color={muted} label={mark.label} /> : null}
              </View>
            ) : null}
          </View>
        )}
      </Card>
      {corner ? (
        <View className={ootd ? 'absolute top-3 right-3' : 'absolute top-[6px] right-[6px]'}>
          {corner}
        </View>
      ) : null}
    </View>
  );
}
