import { fonts, haptic } from '@robes/ui-native';
import { type ReactNode, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

const OPEN_AT = 88;
// A drag this far (or any flick left) rests the row open over its action.
const OPEN_PAST = 28;
// A flick: points per second, the speed iOS reads as a swipe rather than a drag.
const FLICK = 300;
// A drag past this share of the row's width acts at once (iOS's full swipe), never nearer than
// 120 nor further than 180.
const actAt = (width: number) => Math.min(180, Math.max(120, width * 0.4));
// The row takes a drag once it runs this far sideways; a drag that runs this far up or down first
// is the list's scroll. An open row takes a drag either way, so it can be pushed shut.
const TAKE = 10;
const LET_GO = 14;
const BIG = 10_000;

// iOS's swipe-to-act on a row (legacy _wrSwipeInit): a short drag or a flick left rests it open
// at 88 over the action, a long drag acts (with a tick as it passes the point), and a tap on an
// open row closes it. One row for every list that lets something go: the Wardrobe's pieces and
// wishes, the bell's notifications, the Diary's days, a look's rack. `text` is the small caps word
// under the row, `label` what a reader hears; screen readers get it as an action on the row.
// `className` rounds the clip to the row's own corners. The web has no swipe: its rows keep their
// own button.
//
// The drag is a native pan (gesture handler), not a JS responder (v0.10.0, 6 Dec: in a sheet — a
// draft look's pieces, the bell — every swipe sprang back; the Wardrobe page's rows were fine). A
// native sheet's own gestures take a touch from a JS responder the moment a finger drifts up or
// down, whatever the responder asks, so the row closed as it opened. A native pan is settled with
// iOS's gestures before either moves: sideways first, the row has it to the end; up or down first,
// the list scrolls.
export function SwipeRow({
  children,
  text,
  label,
  onAct,
  className = 'rounded-[3px]',
  testID,
}: {
  children: ReactNode;
  text: string;
  label: string;
  onAct: () => void;
  className?: string;
  testID?: string;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);
  const rest = useRef(0);
  const width = useRef(0);
  const armed = useRef(false);
  // While the row has the drag, the row's own press (opening its piece) must not fire on release.
  const dragging = useRef(false);
  const act = useRef(onAct);
  act.current = onAct;
  const settle = (to: number) => {
    rest.current = to;
    setOpen(to !== 0);
    Animated.spring(x, { toValue: to, useNativeDriver: true, bounciness: 0 }).start();
  };
  const pan = usePanGesture({
    runOnJS: true,
    disableReanimated: true,
    // Closed, only a drag left; open, either way.
    activeOffsetX: open ? [-TAKE, TAKE] : [-TAKE, BIG],
    failOffsetY: [-LET_GO, LET_GO],
    onActivate: () => {
      dragging.current = true;
      armed.current = false;
    },
    onUpdate: (e) => {
      const at = Math.max(-(width.current || 400), Math.min(0, rest.current + e.translationX));
      x.setValue(at);
      const past = at <= -actAt(width.current);
      if (past !== armed.current) {
        armed.current = past;
        haptic.selection();
      }
    },
    onFinalize: () => {
      dragging.current = false;
    },
    onDeactivate: (e) => {
      if (e.canceled) {
        settle(0);
        return;
      }
      const at = rest.current + e.translationX;
      if (at <= -actAt(width.current)) {
        settle(0);
        act.current();
      } else if (e.velocityX > FLICK) settle(0);
      else settle(e.velocityX < -FLICK || at <= -OPEN_PAST ? -OPEN_AT : 0);
    },
  });
  return (
    <View
      className={`overflow-hidden bg-accent-warm ${className}`}
      onLayout={(e) => {
        width.current = e.nativeEvent.layout.width;
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => {
          settle(0);
          onAct();
        }}
        className="absolute top-0 right-0 bottom-0 items-center justify-center"
        style={{ width: OPEN_AT }}
      >
        <Text
          className="text-[10px] text-bg uppercase"
          style={{ fontFamily: fonts.sansMedium, letterSpacing: 2 }}
        >
          {text}
        </Text>
      </Pressable>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={{ transform: [{ translateX: x }] }}
          // A pan cancels no press in the row (gesture handler only does that for taps), so once the
          // row has the drag it takes the touch from the press, which then lets go without firing.
          onMoveShouldSetResponderCapture={() => dragging.current}
          onResponderTerminationRequest={() => true}
          testID={testID}
          accessibilityActions={[{ name: 'remove', label }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'remove') onAct();
          }}
        >
          {children}
          {/* An open row takes the tap that would open its piece, and closes. */}
          {open ? (
            <Pressable
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              onPress={() => settle(0)}
              className="absolute inset-0"
              testID={testID ? `${testID}-close` : undefined}
            />
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
