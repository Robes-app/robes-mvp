import { Icon, type IconName } from '@robes/icons/native';
import type { ReactNode } from 'react';
import type { GestureResponderEvent } from 'react-native';
import { View } from 'react-native';
import { Button, type ButtonVariant } from './Button';
import { useColor } from './color';
import { cx } from './cx';
import { Em, Heading, Text } from './Text';

export interface EmptyStateProps {
  title: string;
  // The italic phrase that closes the title ("Nothing planned <em>yet.</em>").
  titleEm?: string;
  body?: string;
  action?: {
    label: string;
    onPress: (event: GestureResponderEvent) => void;
    variant?: ButtonVariant;
  };
  // A glyph over the title on a 64pt white disc (the Front Door's empty Lookbook and wardrobe).
  icon?: IconName;
  // A picture in place of the icon, on the warm selected card: the empty Lookbook and Wardrobe
  // draw the onboarding's photographs (Annie, 18 Dec 2026). Web twin: @robes/ui EmptyState's art.
  art?: ReactNode;
  className?: string;
  testID?: string;
}

// One action at most; outline by default so it never competes with the screen's primary.
export function EmptyState({
  title,
  titleEm,
  body,
  action,
  icon,
  art,
  className,
  testID,
}: EmptyStateProps) {
  const ink = useColor('ink');
  return (
    <View
      testID={testID}
      className={cx(
        'items-center gap-3 rounded-soft border border-dashed px-6',
        art ? 'border-selected-line bg-selected pt-7 pb-8' : 'border-border-control py-10',
        className,
      )}
    >
      {art ? <View className="mb-2 self-stretch items-center">{art}</View> : null}
      {!art && icon ? (
        <View className="mb-1 size-16 items-center justify-center rounded-pill bg-surface-raised">
          <Icon name={icon} size={22} color={ink} />
        </View>
      ) : null}
      <Heading size="md" className="text-center">
        {title}
        {titleEm ? (
          <>
            {' '}
            <Em>{titleEm}</Em>
          </>
        ) : null}
      </Heading>
      {body ? (
        <Text tone="muted" className="text-center">
          {body}
        </Text>
      ) : null}
      {action ? (
        <Button variant={action.variant ?? 'outline'} onPress={action.onPress} className="mt-3">
          {action.label}
        </Button>
      ) : null}
    </View>
  );
}
