import { Icon } from '@robes/icons/native';
import { fonts, MIN_TOUCH, Text, useColor } from '@robes/ui-native';
import { Pressable, View } from 'react-native';

// A sheet's one-answer row (Gender, Age, Investment level, Country): the answer in the serif with lining
// figures, its line beneath, an 18pt radio at the right; selected is the warm fill. Web twin:
// components/settings/option.tsx.
export function Option({
  name,
  desc,
  on,
  onPress,
}: {
  name: string;
  desc: string;
  on: boolean;
  onPress: () => void;
}) {
  const ink = useColor('ink');
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{ minHeight: MIN_TOUCH }}
      className={`flex-row items-center justify-between gap-4 rounded-crisp border px-4 py-3 ${on ? 'border-selected-line bg-selected' : 'border-hairline'}`}
    >
      <View className="flex-1 gap-0.5">
        <Text
          style={{
            fontFamily: fonts.displayRegular,
            fontSize: 17,
            fontVariant: ['lining-nums'],
          }}
        >
          {name}
        </Text>
        {desc ? (
          <Text size="caption" tone="muted">
            {desc}
          </Text>
        ) : null}
      </View>
      <View
        className={`h-[18px] w-[18px] items-center justify-center rounded-full border ${on ? 'border-selected-line bg-surface-raised' : 'border-border-control'}`}
      >
        {on ? <Icon name="check" color={ink} size={12} /> : null}
      </View>
    </Pressable>
  );
}
