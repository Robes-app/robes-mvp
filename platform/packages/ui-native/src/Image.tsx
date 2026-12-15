import {
  Image as ExpoImage,
  type ImageContentFit,
  type ImageContentPosition,
  type ImageLoadEventData,
} from 'expo-image';
import { View } from 'react-native';
import { cx } from './cx';
import { photoSource } from './photo-source';

export const ASPECTS = { '4:5': 4 / 5, '1:1': 1, '3:4': 3 / 4 } as const;
export type Aspect = keyof typeof ASPECTS;

export interface ImageProps {
  source: string;
  // Empty string marks the image decorative.
  alt: string;
  aspect?: Aspect;
  blurhash?: string | null;
  contentFit?: ImageContentFit;
  // Where a cropped photo keeps its middle; centred unless the surface says.
  contentPosition?: ImageContentPosition;
  recyclingKey?: string;
  // Softens the photograph under a veil (a look's picture while her model is drawn).
  blurRadius?: number;
  className?: string;
  testID?: string;
  // The fade from one picture to the next, in ms (200). 0 swaps at once: a picture already
  // loaded standing in for one it matches (rotate's turned photograph).
  transition?: number;
  // The picture's own size once it has loaded.
  onLoadSize?: (size: { width: number; height: number }) => void;
}

// Fixed frame so the layout never shifts while the image or its placeholder loads.
export function Image({
  source,
  alt,
  aspect = '4:5',
  blurhash,
  contentFit = 'cover',
  contentPosition,
  recyclingKey,
  blurRadius,
  className,
  testID,
  transition = 200,
  onLoadSize,
}: ImageProps) {
  const decorative = alt === '';
  return (
    <View
      testID={testID}
      // A contained photo sits on white (a cut-out's own ground); a cropped one never shows its frame.
      className={cx(
        'w-full overflow-hidden',
        contentFit === 'contain' ? 'bg-surface-raised' : 'bg-surface-sunk',
        className,
      )}
      style={{ aspectRatio: ASPECTS[aspect] }}
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={decorative ? undefined : alt}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
    >
      <ExpoImage
        source={photoSource(source)}
        placeholder={blurhash ? { blurhash } : undefined}
        placeholderContentFit={contentFit}
        contentFit={contentFit}
        {...(contentPosition ? { contentPosition } : {})}
        recyclingKey={recyclingKey}
        {...(blurRadius ? { blurRadius } : {})}
        transition={transition}
        {...(onLoadSize ? { onLoad: (e: ImageLoadEventData) => onLoadSize(e.source) } : {})}
        accessible={false}
        style={{ width: '100%', height: '100%' }}
      />
    </View>
  );
}
