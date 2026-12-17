import { BottomSheet, Group, Host, RNHostView } from '@expo/ui/swift-ui';
import {
  type PresentationDetent,
  presentationBackground,
  presentationBackgroundInteraction,
  presentationCornerRadius,
  presentationDetents,
  presentationDragIndicator,
} from '@expo/ui/swift-ui/modifiers';
import { useColor, useToastLift } from '@robes/ui-native';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

// The docked prompt's bar and thread as iOS's own sheet (docked prompt PRD phase 3, N1–N3), on
// iOS only. Three heights: the bar, fitted to what it holds, with the look live and scrolling
// behind it; the thread at half the screen over the dimmed look; full for a long thread. Swiping
// the bar down puts it away to the sparkle, which stays drawn on the look. iOS presents nothing
// over a sheet still on screen, so the screen closes it (`open` false) before it presents anything
// of its own, and waits for `onUp(false)`.

export type DockDetent = 'bar' | 'thread' | 'full';

const THREAD: PresentationDetent = { fraction: 0.5 };
const RADIUS = 22;
// Room for the system grabber above the bar's content.
const GRABBER = 18;
// The bar is never asked for shorter than this. iOS 26 takes up to 34pt off a sheet of about 80 to
// 100pt (measured on the 17e, 17 and 17 Pro Max, 26.5): the bar holding the field alone measures
// 94, opened at 68, and its field and send were dead below the cut (16 Dec 2026).
const BAR_MIN = 108;
// Toasts stand this far clear of the bar.
const TOAST_GAP = 8;
// Pulled this far past the bar, the sheet shows the thread while she is still dragging, and below
// it the bar again: the content follows her finger instead of waiting for the drag to settle.
const PULL = 48;
// iOS says a sheet has gone (onDismiss) only for one it presented. Closed before it rose, or
// refused while something else was presenting, it never says so, and the screen waited on it for
// good: back, × and Schedule look did nothing (Abby, TestFlight 12 Dec). Closed by the screen and
// still unheard of after this long, well past iOS's own dismissal, it counts as gone.
export const DOCK_GONE_MS = 900;

function same(a: PresentationDetent, b: PresentationDetent): boolean {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  if ('height' in a && 'height' in b) return Math.abs(a.height - b.height) < 1;
  if ('fraction' in a && 'fraction' in b) return Math.abs(a.fraction - b.fraction) < 0.01;
  return false;
}

export function DockSheet({
  open,
  detent,
  onDetent,
  onDismiss,
  onUp,
  bar,
  thread,
  barOnly = false,
  testID,
}: {
  open: boolean;
  detent: DockDetent;
  // The sheet was dragged to another height.
  onDetent: (detent: DockDetent) => void;
  // She swiped it away: the dock is the sparkle again. Not called when the screen closes it.
  onDismiss: () => void;
  // The sheet is on screen (true), or has fully gone (false).
  onUp?: (up: boolean) => void;
  // What the bar shows, measured to size its height.
  bar: ReactNode;
  // What the thread shows (its title, the turns, the field).
  thread: ReactNode;
  // Nothing to open into yet (no conversation): the bar is the only height.
  barOnly?: boolean;
  testID?: string;
}) {
  const fill = useColor('surface-raised');
  // The bar's height follows its content (Robes' line, the answer rows, the field).
  const [content, setContent] = useState(160);
  const barHeight = Math.max(content, BAR_MIN);
  // iOS keeps the home indicator's inset (34pt) under a sheet's content, and our content cannot
  // run into it (ignoring the safe area does not reach the hosted view: taking the inset off the
  // height cut the field off, 18 Nov). The bar is its content's height, BAR_MIN at
  // least; the inset is iOS's.
  const BAR: PresentationDetent = { height: barHeight };
  // The sheet's own height as iOS lays it out, which follows her drag.
  const [shown, setShown] = useState(0);
  const pulled = shown > barHeight + PULL;
  const asThread = detent === 'bar' ? pulled : !(shown > 0 && shown <= barHeight + PULL / 2);
  const toDetent = (d: DockDetent): PresentationDetent =>
    d === 'bar' ? BAR : d === 'thread' ? THREAD : 'large';
  // The bar is the one height given in points: one iOS reports from before the bar resized (Robes'
  // line arriving while the sheet stays up, 26 Nov) is still the bar, never the full sheet.
  const fromDetent = (d: PresentationDetent): DockDetent =>
    typeof d === 'object' && 'height' in d ? 'bar' : same(d, THREAD) ? 'thread' : 'full';
  // Toasts are drawn under the sheet: at the bar they stand above it (the thread dims the look,
  // and says what it needs itself).
  useToastLift(open && detent === 'bar' ? barHeight + TOAST_GAP : 0);
  // Whether the screen still means it open, so a close it asked for is not taken for her swipe.
  const meant = useRef(open);
  meant.current = open;
  const up = useRef(onUp);
  up.current = onUp;
  // Whether `onUp(false)` has been said since the sheet was last asked to open.
  const told = useRef(true);
  const gone = useCallback(() => {
    if (told.current) return;
    told.current = true;
    up.current?.(false);
  }, []);
  useEffect(() => {
    if (open) {
      told.current = false;
      up.current?.(true);
      return;
    }
    const t = setTimeout(gone, DOCK_GONE_MS);
    return () => clearTimeout(t);
  }, [open, gone]);
  return (
    <Host style={{ position: 'absolute', width: 0, height: 0 }}>
      <BottomSheet
        isPresented={open}
        onIsPresentedChange={(presented) => {
          if (!presented && meant.current) onDismiss();
        }}
        onDismiss={gone}
      >
        <Group
          modifiers={[
            presentationDetents(barOnly ? [BAR] : [BAR, THREAD, 'large'], {
              selection: toDetent(detent),
              onSelectionChange: (d) => onDetent(fromDetent(d)),
            }),
            // The look stays live under the bar: it scrolls, and its tabs and Edit work (N2).
            presentationBackgroundInteraction({ type: 'enabledUpThrough', detent: BAR }),
            presentationCornerRadius(RADIUS),
            presentationBackground(fill),
            presentationDragIndicator('visible'),
          ]}
        >
          <RNHostView>
            <ScrollView.Context.Provider value={null}>
              <View
                className="flex-1 bg-surface-raised"
                testID={testID}
                onLayout={(e) => setShown(Math.round(e.nativeEvent.layout.height))}
              >
                {!asThread ? (
                  // Laid out at its own height, not the sheet's, so the measure can grow the sheet
                  // (measured inside the sheet it shrank to fit nothing: spike, 18 Nov).
                  <View
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: GRABBER }}
                    onLayout={(e) => {
                      const h = Math.ceil(e.nativeEvent.layout.height);
                      if (h > 0 && Math.abs(h - content) > 1) setContent(h);
                    }}
                  >
                    {bar}
                  </View>
                ) : (
                  <View className="flex-1" style={{ paddingTop: GRABBER }}>
                    {thread}
                  </View>
                )}
              </View>
            </ScrollView.Context.Provider>
          </RNHostView>
        </Group>
      </BottomSheet>
    </Host>
  );
}
