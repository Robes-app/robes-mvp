import { Icon } from '@robes/icons/native';
import { shadowNative } from '@robes/tokens';
import { FINE_EDGE, PrimaryScope, useColor } from '@robes/ui-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useToastLiftOverFoot } from '@/components/toast-foot';

const SPARKLE = 52;

// A piece page's sticky footer (piece pages design, 2 Dec): held at the foot under the scrolling
// record, on the page's cream over a hairline, holding the state's one ink button and, where the
// page shows it, the round sparkle beside it. A toast stands above it. Shared by the Shop piece,
// the wish and her own piece. Web twin: PieceFooter in app/src/components/wardrobe/piece-footer.tsx.
export function PieceFooter({ children }: { children: ReactNode }) {
  const foot = useToastLiftOverFoot(true);
  return (
    <View
      ref={foot.ref}
      onLayout={foot.measure}
      className="flex-row items-center border-hairline bg-bg px-5 py-3"
      style={{ gap: 12, borderTopWidth: FINE_EDGE }}
      testID="piece-footer"
    >
      <PrimaryScope>{children}</PrimaryScope>
    </View>
  );
}

// The round white disc beside the footer's button: the sparkle (Style this piece) on a wish, the
// heart (save it) on a Shop piece, which is styled only once it is on her wishlist (Annie, 2 Dec).
export function SparkleDisc({
  label,
  onPress,
  disabled = false,
  icon = 'looks',
  testID = 'prompt-spark',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: 'looks' | 'heart';
  testID?: string;
}) {
  const ink = useColor('ink');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      className="items-center justify-center rounded-pill border-rule-mid bg-surface-raised"
      style={[shadowNative.float, { width: SPARKLE, height: SPARKLE, borderWidth: FINE_EDGE }]}
    >
      <Icon name={icon} size={20} color={ink} />
    </Pressable>
  );
}
