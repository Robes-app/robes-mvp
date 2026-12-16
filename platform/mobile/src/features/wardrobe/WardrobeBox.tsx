import { useApi } from '@robes/api-client/react';
import { wardrobeBox as copy, wardrobeBoxLine } from '@robes/copy';
import {
  type BoxView,
  LIBERTY_AT,
  stageReached,
  WARDROBE_STAGES,
  type WardrobeStage,
  wardrobeBox,
} from '@robes/core/wardrobe-box';
import { Icon } from '@robes/icons/native';
import {
  Eyebrow,
  FINE_EDGE,
  fonts,
  MIN_TOUCH,
  maxFontSizeMultiplier,
  useColor,
} from '@robes/ui-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text as RNText, View } from 'react-native';
import { nativeAnalytics } from '@/lib/analytics';

// The rotating prompt turns once per Wardrobe visit, from a random start so no prompt always leads.
let visits = Math.floor(Math.random() * 7);

// The wardrobe box (PRD "Your wardrobe box", 14 Dec 2026; moved off Home onto the Wardrobe, Annie
// 16 Dec): the eyebrow and her count over the next stage; one line; the four-stage tracker,
// Stylist the only stage she can tap. It sits under the filters on unfiltered Owned, and above the
// empty state at none. Her count is the Wardrobe's own (`wardrobe.summary`, which an add
// refreshes); `wardrobe.box` is read for Liberty's looks only once she has fifty. The header's +
// adds, so the box has none. Web twin: app/src/components/wardrobe/wardrobe-box.tsx.
export function WardrobeBox({ pieces }: { pieces: number }) {
  const router = useRouter();
  const full = pieces >= LIBERTY_AT;
  const query = useApi('wardrobe.box', undefined, { enabled: full });
  const [visit, setVisit] = useState(visits);
  const [preview, setPreview] = useState(false);
  const liberty = full ? query.data?.liberty : 'styling';
  const view = liberty ? wardrobeBox(pieces, liberty, visit) : null;
  const refetch = useRef(full ? query.refetch : null);
  refetch.current = full ? query.refetch : null;
  // Every visit to the Wardrobe: the next prompt, Liberty's looks again, a view.
  useFocusEffect(
    useCallback(() => {
      visits += 1;
      setVisit(visits);
      setPreview(false);
      void refetch.current?.();
    }, []),
  );
  const viewed = useRef<number | null>(null);
  useEffect(() => {
    if (!view || viewed.current === visit) return;
    viewed.current = visit;
    nativeAnalytics.track('wardrobe_box_viewed', {
      piece_count: pieces,
      next_unlock: view.current,
    });
  }, [view, pieces, visit]);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = pieces;
    const reached = before === null ? null : stageReached(before, pieces);
    if (reached) nativeAnalytics.track('unlock_reached', { stage: reached });
  }, [pieces]);

  if (!view) return null;
  const togglePreview = () => {
    if (!preview) nativeAnalytics.track('stylist_preview_tapped', { piece_count: pieces });
    setPreview((p) => !p);
  };
  const openLooks = () => {
    nativeAnalytics.track('liberty_looks_opened');
    router.push('/looks?tab=suggested');
  };
  return (
    <BoxCard view={view} preview={preview} onPreview={togglePreview} onOpenLooks={openLooks} />
  );
}

export function BoxCard({
  view,
  preview,
  onPreview,
  onOpenLooks,
}: {
  view: BoxView;
  preview: boolean;
  onPreview: () => void;
  onOpenLooks: () => void;
}) {
  const ink = useColor('ink');
  const muted = useColor('ink-muted');
  const faint = useColor('ink-faint');
  const rose = useColor('accent-warm');
  const progress = view.phase === 'progress';
  const line = preview ? { roman: null, italic: copy.preview } : wardrobeBoxLine(view.line);
  const libertyLine = preview || !progress;
  return (
    <View
      className="rounded-xl bg-surface-raised border-rule-mid"
      style={{
        gap: 6,
        borderWidth: FINE_EDGE,
        paddingTop: 12,
        paddingHorizontal: 16,
        paddingBottom: 10,
      }}
      testID="wardrobe-box"
    >
      <View className="flex-row items-center gap-3" style={{ height: 32 }}>
        <Eyebrow accessibilityRole="header" className="flex-1 text-accent-warm">
          {copy.eyebrow}
        </Eyebrow>
        {preview ? (
          <RNText
            maxFontSizeMultiplier={maxFontSizeMultiplier.label}
            style={{ fontFamily: fonts.sansRegular, fontSize: 13, color: faint }}
          >
            {copy.previewCounter}
          </RNText>
        ) : (
          <RNText
            accessibilityLabel={copy.counterSpoken(view.count, view.goal)}
            maxFontSizeMultiplier={maxFontSizeMultiplier.label}
            style={{
              fontFamily: fonts.sansRegular,
              fontSize: 13,
              color: faint,
              fontVariant: ['tabular-nums'],
            }}
            testID="wardrobe-box-counter"
          >
            <RNText style={{ fontFamily: fonts.sansMedium, color: ink }}>{view.count}</RNText>
            {` / ${view.goal}`}
          </RNText>
        )}
        <Corner view={view} preview={preview} onPreview={onPreview} onOpenLooks={onOpenLooks} />
      </View>
      <RNText
        maxFontSizeMultiplier={maxFontSizeMultiplier.label}
        style={{ fontFamily: fonts.displayRegular, fontSize: 17, lineHeight: 20, color: ink }}
        testID="wardrobe-box-line"
      >
        {line.roman ? `${line.roman} ` : null}
        <RNText
          style={{ fontFamily: fonts.displayRegularItalic, color: libertyLine ? rose : muted }}
        >
          {line.italic}
        </RNText>
      </RNText>
      <Tracker view={view} preview={preview} onPreview={progress ? onPreview : undefined} />
    </View>
  );
}

// The header's right edge: × in the Stylist preview, the rose L seal while Liberty styles, the rose
// arrow once the looks are ready; nothing while she is adding.
function Corner({
  view,
  preview,
  onPreview,
  onOpenLooks,
}: {
  view: BoxView;
  preview: boolean;
  onPreview: () => void;
  onOpenLooks: () => void;
}) {
  const ink = useColor('ink');
  const white = useColor('surface-raised');
  if (view.phase === 'styling') {
    return (
      <View
        accessible
        accessibilityLabel={copy.stylingLabel}
        className="items-center justify-center"
        style={{ width: MIN_TOUCH, height: MIN_TOUCH, marginVertical: -6, marginRight: -8 }}
      >
        <Seal size={24} />
      </View>
    );
  }
  const ready = view.phase === 'ready';
  if (!ready && !preview) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={ready ? copy.openLooks : copy.closePreview}
      onPress={ready ? onOpenLooks : onPreview}
      className="items-center justify-center"
      style={{ width: MIN_TOUCH, height: MIN_TOUCH, marginVertical: -6, marginRight: -8 }}
      testID={ready ? 'wardrobe-box-looks' : 'wardrobe-box-close'}
    >
      <View
        className={`size-8 items-center justify-center rounded-full ${ready ? 'bg-accent-warm' : 'bg-surface-sunk'}`}
      >
        <Icon name={ready ? 'forward' : 'close'} size={14} color={ready ? white : ink} />
      </View>
    </Pressable>
  );
}

// Liberty's seal: an outline L until fifty pieces, then solid rose.
function Seal({ size = 14, solid = false }: { size?: number; solid?: boolean }) {
  const rose = useColor('accent-warm');
  const white = useColor('surface-raised');
  return (
    <View
      aria-hidden
      className="items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        borderWidth: 1,
        borderColor: rose,
        backgroundColor: solid ? rose : white,
      }}
    >
      <RNText
        allowFontScaling={false}
        style={{
          fontFamily: fonts.displayRegularItalic,
          fontSize: Math.round(size * 0.72),
          lineHeight: Math.round(size * 0.8),
          color: solid ? white : rose,
        }}
      >
        L
      </RNText>
    </View>
  );
}

const STAGE_INDEX = Object.fromEntries(WARDROBE_STAGES.map((s, i) => [s, i])) as Record<
  WardrobeStage,
  number
>;

// Four equal segments, a 3pt bar over each stage's italic name. Liberty's segment is always rose.
function Tracker({
  view,
  preview = false,
  onPreview,
}: {
  view: BoxView;
  preview?: boolean;
  onPreview?: (() => void) | undefined;
}) {
  const ink = useColor('ink');
  const faint = useColor('ink-faint');
  const rose = useColor('accent-warm');
  const current = STAGE_INDEX[view.current];
  return (
    <View
      className="flex-row"
      style={{ gap: 4, marginHorizontal: -7 }}
      accessibilityLabel={copy.counterSpoken(view.count, view.goal)}
    >
      {WARDROBE_STAGES.map((stage, i) => {
        const liberty = stage === 'liberty';
        const bar = (
          <View
            className="overflow-hidden rounded-sm bg-surface-sunk"
            style={{ height: 3, borderRadius: 2 }}
          >
            <View
              style={{
                width: `${Math.round((view.fills[i] ?? 0) * 1000) / 10}%`,
                height: 3,
                borderRadius: 2,
                backgroundColor: liberty ? rose : ink,
              }}
            />
          </View>
        );
        const color = liberty ? rose : i <= current ? ink : faint;
        const label = (
          <View className="flex-row items-center" style={{ gap: 4 }}>
            {liberty ? <Seal solid={view.phase !== 'progress'} /> : null}
            <RNText
              numberOfLines={1}
              // Four captions share the card's width: larger, they cut to "Occa…". The headline and
              // the count above grow, and the row speaks the count.
              maxFontSizeMultiplier={1}
              style={{
                fontFamily: fonts.displayRegularItalic,
                fontSize: 15,
                lineHeight: 17,
                color,
                ...(liberty && onPreview
                  ? {
                      textDecorationLine: 'underline',
                      textDecorationStyle: 'dotted',
                      textDecorationColor: rose,
                    }
                  : null),
              }}
            >
              {copy.stages[stage]}
            </RNText>
            {liberty && onPreview ? <Icon name="forward" size={11} color={rose} /> : null}
          </View>
        );
        const cell = { height: MIN_TOUCH, paddingTop: 8, paddingHorizontal: 7, paddingBottom: 7 };
        if (liberty && onPreview) {
          return (
            <Pressable
              key={stage}
              accessibilityRole="button"
              accessibilityLabel={copy.previewLabel}
              accessibilityState={{ selected: preview }}
              onPress={onPreview}
              className={`flex-1 justify-between rounded-lg border ${preview ? 'border-selected-line bg-selected' : 'border-transparent'}`}
              style={cell}
              testID="wardrobe-box-stylist"
            >
              {bar}
              {label}
            </Pressable>
          );
        }
        return (
          <View
            key={stage}
            className="flex-1 justify-between border border-transparent"
            style={cell}
          >
            {bar}
            {label}
          </View>
        );
      })}
    </View>
  );
}
