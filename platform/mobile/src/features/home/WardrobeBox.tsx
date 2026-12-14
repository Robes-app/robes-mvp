import { useApi } from '@robes/api-client/react';
import { wardrobeBox as copy, wardrobeBoxLine } from '@robes/copy';
import {
  type BoxView,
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
import { AddPiecesSheet } from '@/features/wardrobe/add/AddPiecesSheet';
import { nativeAnalytics } from '@/lib/analytics';

// The box's fixed height in every state (PRD, Design specs).
export const WARDROBE_BOX_HEIGHT = 126;

// The rotating prompt turns once per Home visit, from a random start so no prompt always leads.
let visits = Math.floor(Math.random() * 7);

// Home's latest visit, so the Wardrobe's card shows the prompt Home last showed.
export const homeVisit = (): number => visits;

// Home's wardrobe box (PRD "Your wardrobe box", 14 Dec 2026; design canvas iteration 3): the
// eyebrow, her count over the next stage and the round cream +; one line; the four-stage tracker,
// Stylist the only stage she can tap. The + opens the Add pieces sheet over Home, which files as
// it does from the Wardrobe. Web twin: app/src/components/home/wardrobe-box.tsx.
export function WardrobeBox() {
  const router = useRouter();
  const query = useApi('wardrobe.box');
  const [visit, setVisit] = useState(visits);
  const [preview, setPreview] = useState(false);
  const [adding, setAdding] = useState(false);
  const data = query.data;
  const view = data ? wardrobeBox(data.pieces, data.liberty, visit) : null;
  const refetch = useRef(query.refetch);
  refetch.current = query.refetch;
  // Every visit to Home: the count again (pieces added elsewhere), the next prompt, a view.
  useFocusEffect(
    useCallback(() => {
      visits += 1;
      setVisit(visits);
      setPreview(false);
      void refetch.current();
    }, []),
  );
  const viewed = useRef<number | null>(null);
  useEffect(() => {
    if (!view || !data || viewed.current === visit) return;
    viewed.current = visit;
    nativeAnalytics.track('wardrobe_box_viewed', {
      piece_count: data.pieces,
      next_unlock: view.current,
    });
  }, [view, data, visit]);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!data) return;
    const before = seen.current;
    seen.current = data.pieces;
    const reached = before === null ? null : stageReached(before, data.pieces);
    if (reached) nativeAnalytics.track('unlock_reached', { stage: reached });
  }, [data]);

  if (!view || !data) return null;
  const add = () => {
    nativeAnalytics.track('wardrobe_box_add_tapped', { piece_count: data.pieces });
    nativeAnalytics.track('add_pieces_drawer_opened', { source: 'home_box' });
    setAdding(true);
  };
  const togglePreview = () => {
    if (!preview) nativeAnalytics.track('stylist_preview_tapped', { piece_count: data.pieces });
    setPreview((p) => !p);
  };
  const openLooks = () => {
    nativeAnalytics.track('liberty_looks_opened');
    router.push('/looks?tab=suggested');
  };
  return (
    <>
      <BoxCard
        view={view}
        preview={preview}
        onAdd={add}
        onPreview={togglePreview}
        onOpenLooks={openLooks}
      />
      <AddPiecesSheet open={adding} onClose={() => setAdding(false)} to="wardrobe" />
    </>
  );
}

export function BoxCard({
  view,
  preview,
  onAdd,
  onPreview,
  onOpenLooks,
}: {
  view: BoxView;
  preview: boolean;
  onAdd: () => void;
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
      className="justify-between rounded-xl bg-surface-raised border-rule-mid"
      style={{
        height: WARDROBE_BOX_HEIGHT,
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
        <Corner
          view={view}
          preview={preview}
          onAdd={onAdd}
          onPreview={onPreview}
          onOpenLooks={onOpenLooks}
        />
      </View>
      <RNText
        numberOfLines={1}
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
      <Tracker view={view} labels preview={preview} onPreview={progress ? onPreview : undefined} />
    </View>
  );
}

// The header's right edge: the + while she is adding (× in the Stylist preview), the rose L seal
// while Liberty styles, the rose arrow once the looks are ready.
function Corner({
  view,
  preview,
  onAdd,
  onPreview,
  onOpenLooks,
}: {
  view: BoxView;
  preview: boolean;
  onAdd: () => void;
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={ready ? copy.openLooks : preview ? copy.closePreview : copy.add}
      onPress={ready ? onOpenLooks : preview ? onPreview : onAdd}
      className="items-center justify-center"
      style={{ width: MIN_TOUCH, height: MIN_TOUCH, marginVertical: -6, marginRight: -8 }}
      testID={ready ? 'wardrobe-box-looks' : preview ? 'wardrobe-box-close' : 'wardrobe-box-add'}
    >
      <View
        className={`size-8 items-center justify-center rounded-full ${ready ? 'bg-accent-warm' : 'bg-surface-sunk'}`}
      >
        <Icon
          name={ready ? 'forward' : preview ? 'close' : 'plus'}
          size={14}
          color={ready ? white : ink}
        />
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

// Four equal segments, a 3pt bar over each stage's italic name (labels on Home; the Wardrobe's
// card draws the bars alone). Liberty's segment is always rose.
export function Tracker({
  view,
  labels,
  preview = false,
  onPreview,
}: {
  view: BoxView;
  labels: boolean;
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
      style={{ gap: 4, marginHorizontal: labels ? -7 : 0 }}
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
        if (!labels) {
          return (
            <View key={stage} className="flex-1">
              {bar}
            </View>
          );
        }
        const color = liberty ? rose : i <= current ? ink : faint;
        const label = (
          <View className="flex-row items-center" style={{ gap: 4 }}>
            {liberty ? <Seal solid={view.phase !== 'progress'} /> : null}
            <RNText
              numberOfLines={1}
              maxFontSizeMultiplier={maxFontSizeMultiplier.label}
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

// The Wardrobe's progress card under the filters while she has fewer than fifty pieces (PRD,
// Flow step 3): the same line and counter as Home's box, the tracker without its labels.
export function WardrobeProgress({ pieces }: { pieces: number }) {
  const ink = useColor('ink');
  const muted = useColor('ink-muted');
  const faint = useColor('ink-faint');
  const view = wardrobeBox(pieces, 'styling', homeVisit());
  if (view?.phase !== 'progress') return null;
  const line = wardrobeBoxLine(view.line);
  return (
    <View
      className="gap-2.5 rounded-xl bg-surface-raised border-rule-mid"
      style={{ borderWidth: FINE_EDGE, paddingVertical: 12, paddingHorizontal: 16 }}
      testID="wardrobe-progress"
    >
      <View className="flex-row items-center gap-3">
        <RNText
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontSizeMultiplier.label}
          className="flex-1"
          style={{ fontFamily: fonts.displayRegular, fontSize: 17, lineHeight: 20, color: ink }}
        >
          {line.roman ? `${line.roman} ` : null}
          <RNText style={{ fontFamily: fonts.displayRegularItalic, color: muted }}>
            {line.italic}
          </RNText>
        </RNText>
        <RNText
          accessibilityLabel={copy.counterSpoken(view.count, view.goal)}
          maxFontSizeMultiplier={maxFontSizeMultiplier.label}
          style={{
            fontFamily: fonts.sansRegular,
            fontSize: 13,
            color: faint,
            fontVariant: ['tabular-nums'],
          }}
        >
          <RNText style={{ fontFamily: fonts.sansMedium, color: ink }}>{view.count}</RNText>
          {` / ${view.goal}`}
        </RNText>
      </View>
      <Tracker view={view} labels={false} />
    </View>
  );
}
