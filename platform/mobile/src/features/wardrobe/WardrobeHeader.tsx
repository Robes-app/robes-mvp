import { wardrobe as copy } from '@robes/copy';
import type { WardrobeLayout } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/native';
import {
  FINE_EDGE,
  fonts,
  IconButton,
  maxFontSizeMultiplier,
  SegmentedControl,
  Tabs,
  Text as UiText,
  useColor,
} from '@robes/ui-native';
import { TextInput, View } from 'react-native';

// Owned · Wishlist · Shop: Shop stands disabled while its flag is off (look prompt PRD H1).
// Waiting receipts are announced by the bell, not on the page.
export type Segment = 'pieces' | 'wishlist' | 'shop';
const TABS = [copy.segments.owned, copy.segments.wishlist, copy.segments.shop] as const;
type TabLabel = (typeof TABS)[number];
const LABELS: Record<Segment, TabLabel> = {
  pieces: copy.segments.owned,
  wishlist: copy.segments.wishlist,
  shop: copy.segments.shop,
};
const segmentOf = (label: TabLabel): Segment =>
  label === copy.segments.shop ? 'shop' : label === copy.segments.wishlist ? 'wishlist' : 'pieces';

// The tab's pinned toolbar (Front Door PRD rev 3 §7.1): underline tabs with their glyphs and the
// ink + at the right (Annie, 16 Dec: testers missed the white one), gone while the segment's empty
// state carries the add. Web twin: WardrobeHeader in app/src/components/wardrobe/wardrobe-header.tsx.
export function HeaderRow({
  segment,
  onSegment,
  addLabel,
  onAdd,
  shop = false,
}: {
  segment: Segment;
  onSegment: (s: Segment) => void;
  addLabel: string;
  onAdd: (() => void) | null;
  // The Shop is open (its flag, GET /me/features).
  shop?: boolean;
}) {
  return (
    <Tabs
      items={TABS}
      value={LABELS[segment]}
      onChange={(label) => onSegment(segmentOf(label))}
      icons={{
        [copy.segments.owned]: 'wardrobe',
        [copy.segments.wishlist]: 'heart',
        [copy.segments.shop]: 'shop',
      }}
      disabled={shop ? [] : [copy.segments.shop]}
      trailing={
        onAdd ? (
          <IconButton icon="plus" label={addLabel} onPress={onAdd} filled testID="wardrobe-add" />
        ) : undefined
      }
      testID="wardrobe-tabs"
    />
  );
}

// The count row: a FIXED 32pt, the count in italic serif and the grid | list toggle. The Filter
// moved into the row of chips above it (PRD §7.1).
export function CountRow({
  count,
  layout,
  onLayout,
}: {
  count: string | null;
  layout: WardrobeLayout;
  onLayout: (next: WardrobeLayout) => void;
}) {
  return (
    <View className="mt-3 mb-3 h-9 flex-row items-center justify-between gap-3 px-5">
      <UiText
        className="text-[19px] text-ink-faint"
        style={{ fontFamily: fonts.displayItalic }}
        accessibilityLiveRegion="polite"
      >
        {count ?? ''}
      </UiText>
      <LayoutToggle layout={layout} onLayout={onLayout} />
    </View>
  );
}

// The row under the glass (Robes MVP 2b/3b): a 40pt pill to search what's below, and the grid |
// list toggle beside it where the screen has both. It replaces the count line: the grid says how
// much there is. Lookbook, Wardrobe and the Wishlist share it.
export function SearchRow({
  placeholder,
  value,
  onChange,
  layout,
  onLayout,
  testID,
}: {
  placeholder: string;
  value: string;
  onChange: (next: string) => void;
  layout?: WardrobeLayout;
  onLayout?: (next: WardrobeLayout) => void;
  testID?: string;
}) {
  const ink = useColor('ink');
  const muted = useColor('ink-muted');
  const hint = useColor('placeholder');
  return (
    <View className="mt-4 mb-3 flex-row items-center gap-2.5">
      <View
        className="min-h-10 min-w-0 flex-1 flex-row items-center gap-2.5 rounded-pill border-rule-mid bg-surface-raised px-4"
        style={{ borderWidth: FINE_EDGE }}
      >
        <Icon name="search" size={13} color={muted} />
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={hint}
          accessibilityLabel={placeholder}
          returnKeyType="search"
          autoCorrect={false}
          clearButtonMode="while-editing"
          // The field fills the pill, so a descender (the y of "your") is never clipped (Annie,
          // 15 Nov); with large text the pill grows with it and the words stay centred.
          maxFontSizeMultiplier={maxFontSizeMultiplier.control}
          className="min-h-10 min-w-0 flex-1 self-stretch py-1"
          style={{ fontFamily: fonts.sans, fontSize: 14, color: ink }}
          testID={testID}
        />
      </View>
      {layout && onLayout ? <LayoutToggle layout={layout} onLayout={onLayout} /> : null}
    </View>
  );
}

// The small grid | list control, the wardrobe's and The Rack's (Front Door PRD rev 3 §4.6).
export function LayoutToggle({
  layout,
  onLayout,
}: {
  layout: WardrobeLayout;
  onLayout: (next: WardrobeLayout) => void;
}) {
  return (
    <SegmentedControl
      size="sm"
      label={copy.header.layout}
      options={[
        { value: 'grid', label: copy.header.grid, icon: 'grid' },
        { value: 'list', label: copy.header.list, icon: 'list' },
      ]}
      value={layout}
      onChange={onLayout}
    />
  );
}
