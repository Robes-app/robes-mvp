import { firstRun } from '@robes/copy';
import { fonts, maxFontSizeMultiplier, useColor } from '@robes/ui-native';
import { Image } from 'expo-image';
import { Text as RNText, View } from 'react-native';

// The onboarding's photographs (canvas "Robes onboarding — prototype", Q3 and Q4), bundled (Metro
// needs a literal require per file), drawn again by the empty Lookbook and Wardrobe so the two feel
// like the steps she skipped (Annie, 18 Dec 2026). Web twin: components/first-run/first-run-art.tsx.
const LOOK_PHOTOS = [
  require('../../assets/onboarding/look-1.jpg'),
  require('../../assets/onboarding/look-2.jpg'),
  require('../../assets/onboarding/look-3.jpg'),
] as const;
// In the order of firstRun.pieces.examples: Jacket, Knit, Jeans, Dress, Boots, Bag.
const PIECE_PHOTOS = [
  require('../../assets/onboarding/piece-jacket.jpg'),
  require('../../assets/onboarding/piece-knit.jpg'),
  require('../../assets/onboarding/piece-jeans.jpg'),
  require('../../assets/onboarding/piece-dress.jpg'),
  require('../../assets/onboarding/piece-boots.jpg'),
  require('../../assets/onboarding/piece-bag.jpg'),
] as const;

const PIECE_GAP = 10;

// Onboarding's fan, and the smaller one an empty state's card holds.
const FAN_SIZES = {
  step: { height: 220, width: 140, photo: 187, offset: 100 },
  card: { height: 200, width: 124, photo: 166, offset: 88 },
} as const;

// Three saved looks, fanned: the kind of picture a saved look is.
export function LookFan({ size = 'step' }: { size?: keyof typeof FAN_SIZES }) {
  const s = FAN_SIZES[size];
  const fan = [
    { x: -s.offset, y: 16, r: '-6deg', z: 1 },
    { x: s.offset, y: 16, r: '6deg', z: 1 },
    { x: 0, y: 0, r: '0deg', z: 2 },
  ] as const;
  return (
    <View
      accessible={false}
      className="items-center justify-center self-stretch"
      style={{ height: s.height }}
    >
      {LOOK_PHOTOS.map((src, i) => {
        const t = fan[i] ?? fan[2];
        return (
          <View
            key={t.r}
            className="absolute overflow-hidden rounded-thumb border-4 border-surface-raised bg-surface-sunk"
            style={{
              width: s.width,
              height: s.photo,
              zIndex: t.z,
              transform: [{ translateX: t.x }, { translateY: t.y }, { rotate: t.r }],
            }}
          >
            <Image
              source={src}
              contentFit="cover"
              accessible={false}
              style={{ width: '100%', height: '100%' }}
            />
          </View>
        );
      })}
    </View>
  );
}

// The kinds of piece she might start from: a photograph each, its name under it. Full width on the
// onboarding step; an empty state's card gives it a width.
export function PieceExamples({ width }: { width?: number }) {
  const rose = useColor('accent-warm');
  // Three across in a given width, its two 10pt gaps taken out first: 31% of a narrow grid plus the
  // gaps overflowed and wrapped two across (Annie, 18 Dec).
  const cell = width ? (width - 2 * PIECE_GAP) / 3 : '31%';
  return (
    <View
      accessible={false}
      className="flex-row flex-wrap gap-y-3.5"
      style={{ columnGap: PIECE_GAP, ...(width ? { width } : null) }}
    >
      {firstRun.pieces.examples.map((label, i) => (
        <View key={label} className="gap-1.5" style={{ width: cell }}>
          <View
            className="overflow-hidden rounded-thumb bg-surface-raised"
            style={{ aspectRatio: 4 / 5 }}
          >
            <Image
              source={PIECE_PHOTOS[i]}
              contentFit="cover"
              accessible={false}
              style={{ width: '100%', height: '100%' }}
            />
          </View>
          <RNText
            maxFontSizeMultiplier={maxFontSizeMultiplier.label}
            style={{
              fontFamily: fonts.sansMedium,
              fontSize: 9,
              letterSpacing: 9 * 0.18,
              textTransform: 'uppercase',
              color: rose,
            }}
          >
            {label}
          </RNText>
        </View>
      ))}
    </View>
  );
}
