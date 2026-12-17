import { isGone } from '@robes/api-client';
import { useApi, useApiClient } from '@robes/api-client/react';
import {
  type CreateLookInput,
  type Look,
  type LookAskInput,
  lookStack,
  type Model,
  type Piece,
  shopPictureImage,
  type Wish,
  wishRow,
} from '@robes/contracts';
import { lookbook, looks as looksCopy, ui, wardrobe } from '@robes/copy';
import { readsAsThey } from '@robes/core/avatar';
import {
  type Balance,
  capturePill,
  changeableRows,
  cropsLanding,
  type DockMove,
  type DockState,
  defaultSources,
  dockDot,
  dockNext,
  dockStart,
  dressingLine,
  type ImageStage,
  isCaptureRow,
  nameNoBrand,
  pictureLanding,
  type RackRow,
  type Source,
  type Sources,
  type StageCard,
  sourceBalance,
  stageChanged,
  stageFront,
  stageInFront,
  toggleSource,
} from '@robes/core/looks';
import type { WardrobeLayout } from '@robes/core/wardrobe';
import { shortRange } from '@robes/core/weather';
import { Icon } from '@robes/icons/native';
import {
  AlertDialog,
  type AlertDialogAction,
  Button,
  DrawerHeader,
  EmptyState,
  FINE_EDGE,
  fonts,
  Glass,
  Image,
  PrimaryScope,
  Skeleton,
  Tabs,
  Text,
  useColor,
  useReducedMotion,
  useToast,
} from '@robes/ui-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  type HostInstance,
  Linking,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBareScreen } from '@/components/StackScreen';
import { useToastLiftOverFoot } from '@/components/toast-foot';
import { useAiConsentGate } from '@/features/consent/AiConsent';
import { dayOrigin } from '@/features/home/day-origin';
import { pickOne, usePhotoFiling } from '@/features/home/file-photo';
import { AddPiecesSheet } from '@/features/wardrobe/add/AddPiecesSheet';
import { foundHref } from '@/features/wardrobe/add/flow';
import { useAllPieces } from '@/features/wardrobe/pieces';
import { LayoutToggle } from '@/features/wardrobe/WardrobeHeader';
import { useWishOf } from '@/features/wardrobe/wishlist';
import { nativeAnalytics } from '@/lib/analytics';
import { useArrived, useLeaveSheetFor } from '@/lib/arrival';
import { errorMessage, useShownFailure } from '@/lib/errors';
import { useFeatures } from '@/lib/features';
import { renditionUri } from '@/lib/images';
import { useKeyboardOverlap } from '@/lib/keyboard';
import { localPhoto } from '@/lib/local-photos';
import { pieceStart } from '@/lib/piece-start';
import { Answers, Feedback, FeedbackTokens, ThreadLines, Thumbs } from './AdjustDock';
import { type Adjust, useAdjust } from './adjust';
import { CapturePieces, CaptureRow, FindingRows, FoundSheet, shopAskOf } from './CaptureRack';
import { useCaptureRack } from './capture-rack';
import { DayContext, DayMeta } from './DayContext';
import { DiarySheet } from './DiarySheet';
import { useDockYield } from './dock-yield';
import { takeFoundWish } from './found-wish';
import { CardPicture, ImageManager } from './ImageManager';
import { LookDetails } from './LookDetails';
import { LookPicture } from './LookPicture';
import { PERSON_CROP } from './LookTile';
import { LookVerdict } from './LookVerdict';
import { onRackIds, useLookEditor } from './look-editor';
import { useImageStage } from './look-images';
import {
  isDraftsFull,
  useInvalidateLooks,
  useJobResult,
  useLetGo,
  useRefreshDayReads,
  useSaveLook,
} from './look-states';
import { PieceList } from './PieceList';
import { type PickerMode, PiecePicker } from './PiecePicker';
import { RackCard } from './RackCard';
import { RackGrid } from './RackGrid';
import { RackRowCard } from './RackRow';
import { ImageStack, useDressOnOpen } from './SavedLook';
import { Scanning } from './ScanLine';
import { SeasonsView } from './SeasonsView';
import { PromptDock, StylingCard } from './StylingCard';
import { useRemoveLook } from './saved-looks';
import { TagsView, useLookDetails } from './TagsView';
import { WornView } from './WornView';

const copy = lookbook.draftLook;
const d = lookbook.draft;
// Picks made together dress the model once: the wait after the last before it is drawn.
const DRESS_SETTLE_MS = 800;
// Longest wait for the picker to say it has gone before her first picks make the draft anyway.
const PICKS_FALLBACK_MS = 1200;
// How long "Look updated" stands (Capture PRD 3.5).
const UPDATED_MS = 2600;
// Which pictures the look holds, so a redraw that has landed reads as a change.
const pictureKey = (look: Look) =>
  [look.image, look.model, look.photo].map((p) => p?.assetId ?? '').join('|');
const TABS = [lookbook.savedLook.tabs.pieces, lookbook.savedLook.tabs.details] as const;
type Tab = (typeof TABS)[number];
// Details on a look not yet made (sheet taps brief, 9 Dec): the form, empty and ready to fill.
const NO_DETAILS = { name: '', tags: [], seasons: [], timesWorn: 0, lastWornOn: null };
// Where a draft made from that empty form opens: on Details, with the row she tapped.
type DetailsOpening = { subview: 'tags' | 'seasons' | null };

// `sheet` over the screen that opened it; `page` on a deep link; `saved` is a saved look's own
// page (Felix 3e: the back disc on the photo, Schedule look at the foot — Update look in its place
// while a change waits, PRD §6.1; D17).
export type DraftPresentation = 'sheet' | 'page' | 'saved';

const pronoun = (m: Model | undefined) =>
  m?.presence === 'man' ? 'him' : readsAsThey(m?.presence) ? 'them' : 'her';

// The dressing lines (design 3b), one at a time while the picture is drawn.
export function useDressingLine(lines: readonly string[], on: boolean): string {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setI((n) => n + 1), 2200);
    return () => clearInterval(t);
  }, [on]);
  return lines[i % lines.length] ?? '';
}

// A photograph from the picker's "Photograph one": the camera, then the piece it is filed as.
function useSnap(onFiled: (piece: Piece) => void) {
  const photo = usePhotoFiling();
  const [refused, setRefused] = useState(false);
  const filed = photo.filing.phase === 'filed' ? photo.filing.piece : null;
  const done = useRef(onFiled);
  done.current = onFiled;
  useEffect(() => {
    if (!filed) return;
    photo.reset();
    done.current(filed);
  });
  return {
    reading: photo.filing.phase === 'uploading' || photo.filing.phase === 'reading',
    snap: async () => {
      const picked = await pickOne('camera');
      if (picked === 'denied') setRefused(true);
      else if (picked) void photo.file(picked);
    },
    refused,
    dismiss: () => setRefused(false),
  };
}

// A camera she refused before: what is wrong, and the way to put it right.
function CameraOffAlert({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = wardrobe.camera;
  return (
    <AlertDialog
      open={open}
      title={c.unreachable}
      message={wardrobe.capture.camera.denied}
      actions={[
        {
          label: c.settings,
          variant: 'primary',
          onPress: () => {
            onClose();
            void Linking.openSettings();
          },
        },
        { label: c.notNow, variant: 'outline', onPress: onClose },
      ]}
      onDismiss={onClose}
      testID="camera-off"
    />
  );
}

// The prompt's two sources (look prompt PRD S1–S6): her wardrobe alone once she has one, Shop
// alone while it is empty, until she says otherwise. The choice lasts for this look's thread and
// is never stored. `owned` is null while the wardrobe's count loads.
function useSources(
  owned: number | null,
  initial: Sources | null = null,
): {
  sources: Sources;
  // She owns nothing: Wardrobe is faded, and a tap on it opens "Your wardrobe is empty" (S3).
  empty: boolean;
  toggle: (which: Source) => void;
  balance: Balance;
  // Changed since the look was last applied (a saved look's Update, PRD §6.1).
  changed: boolean;
  settle: () => void;
} {
  // `initial`: what she had chosen in the box her brief was sent from; the draft keeps it.
  const [chosen, setChosen] = useState<Sources | null>(initial);
  const [applied, setApplied] = useState<Balance | null>(null);
  const count = owned ?? 1;
  const rest = defaultSources(count);
  const sources = chosen ?? rest;
  const balance = sourceBalance(sources);
  return {
    sources,
    empty: owned === 0,
    toggle: (which) => setChosen(toggleSource(sources, which, count)),
    balance,
    changed: chosen !== null && balance !== (applied ?? sourceBalance(rest)),
    settle: () => setApplied(balance),
  };
}

// A tap on Wardrobe while she owns nothing (S3, docked prompt PRD W2): a centred alert, never a
// switch. iOS shows one modal at a time, so the prompt's sheet steps down for it; `onClosed` (once
// it has gone) is where the prompt comes back (B7, 16 Nov), and where Add pieces opens its sheet.
// Web twin: draft-look.tsx EmptyWardrobeAlert.
function EmptyWardrobeAlert({
  open,
  onClose,
  onClosed,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
  onAdd: () => void;
}) {
  const adding = useRef(false);
  return (
    <AlertDialog
      open={open}
      title={copy.emptyWardrobe.title}
      message={copy.emptyWardrobe.body}
      actions={[
        {
          label: copy.emptyWardrobe.add,
          variant: 'primary',
          onPress: () => {
            adding.current = true;
            onClose();
          },
        },
        { label: copy.emptyWardrobe.notNow, variant: 'outline', onPress: onClose },
      ]}
      onDismiss={onClose}
      onClosed={() => {
        if (!adding.current) return onClosed();
        adding.current = false;
        onAdd();
      }}
      testID="empty-wardrobe"
    />
  );
}

// The day's weather for the look prompt, while its chip stands (D22; the ask's context).
function useAskContext(date: string | null, weatherOff: boolean): LookAskInput['context'] {
  const today = useApi('today.get', undefined, { enabled: date !== null });
  if (!date || weatherOff) return undefined;
  const day = today.data?.diary?.days.find((x) => x.date === date);
  const wx = day?.weather;
  if (!wx) return undefined;
  const city = day.place?.city ?? wx.city ?? '';
  return { weather: `${shortRange(wx.tempRange)}${city ? ` in ${city}` : ''}`.slice(0, 60) };
}

// Over the rack's grid, which carries no actions (Annie, 1 Dec, design 05b): a quiet line at the
// right, the list glyph and "Toggle on list view to edit"; a tap turns the rack to the list. Web
// twin: GridHint in draft-look.tsx.
function GridHint({ onList }: { onList: () => void }) {
  const muted = useColor('ink-muted');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={lookbook.rack.gridHint}
      onPress={onList}
      testID="rack-grid-hint"
      className="min-h-11 flex-row items-center gap-1.5 self-end"
    >
      <Icon name="list" size={13} color={muted} />
      <Text tone="muted" style={{ fontSize: 12 }}>
        {lookbook.rack.gridHint}
      </Text>
    </Pressable>
  );
}

// The Rack (PRD §4.6): the rows or the tiles, and the add slot under them; its controls sit on the
// Pieces · Details line. Before the first piece the Rack card stands alone; after it, under them.
function Rack({
  rows,
  imageOf,
  layout,
  hasWardrobe,
  onAdd,
  onOpen,
  onList,
  children,
}: {
  rows: readonly RackRow[];
  imageOf: Parameters<typeof RackGrid>[0]['imageOf'];
  layout: WardrobeLayout;
  hasWardrobe: boolean;
  onAdd: () => void;
  onOpen?: (row: RackRow) => void;
  // The grid's hint turns the rack to the list, where its pieces are edited.
  onList: () => void;
  // The rows, as RackRowCards.
  children: ReactNode;
}) {
  if (rows.length === 0) return <RackCard hasWardrobe={hasWardrobe} onPress={onAdd} />;
  return (
    <View className="gap-2.5" testID="the-rack">
      {/* Once a piece hangs the Rack card stands under the rows as the add slot, the same card an
          empty rack shows (sheet taps brief, 9 Dec; supersedes the + hanger chip of 15 Nov). */}
      {layout === 'grid' ? (
        <>
          <GridHint onList={onList} />
          <RackGrid rows={rows} imageOf={imageOf} {...(onOpen ? { onOpen } : {})} />
        </>
      ) : (
        <PieceList>{children}</PieceList>
      )}
      <RackCard hasWardrobe={hasWardrobe} onPress={onAdd} testID="rack-add" />
    </View>
  );
}

// The draft look (Felix DraftLook; plan 2026-11-06 D14, D17, D18): ONE component for every draft
// — from Describe, built by hand, started from a piece — presented as a form sheet over whatever
// started it (app/looks/draft/[id].tsx), and for a saved look, which edits in place on its own
// page (3e) and in the Edit look sheet from Home (3k). The header carries × and the ink done disc;
// under the photo (the image stack) sit Pieces · Details, the piece list with its add slot, and
// the docked prompt, whose sends feed the one thread (`useAdjust`) and draw the picture once it lands; a look Robes made is restyled whole from the
// thread's Restyle it all. A
// saved look's changes wait for Update look. `id` is a look, or 'new' before the first piece. Web
// twin: app/src/components/looks/draft-look.tsx.
// Her words, when Robes made the draft from them just now: what heads its thread, and what she
// chose in the box they went from.
type DraftBrief = { words: string; occasion?: string; sources?: Sources; weatherOff?: boolean };

export function DraftLook({
  id,
  pieceId,
  day,
  images,
  pick = false,
  schedule,
  job,
  from,
  fromWish = false,
  presentation,
  onClose,
}: {
  id: string;
  pieceId?: string;
  // Style a piece (handoff 24 Nov): the job her piece's page started, which this new draft follows,
  // and the piece she goes back to once the draft is saved or let go — a wish when `fromWish`.
  job?: string;
  from?: string;
  fromWish?: boolean;
  // The day the draft is for (home's door): Save pins it there; Discard goes back to that day.
  day?: string;
  // Opened from Home's image stack (3k): image mode, Add a photo in focus (D19).
  images?: 'add';
  // New Look › From pieces (Front Door PRD rev 3 §5.5): a new draft with the piece picker up.
  pick?: boolean;
  // A saved look opened with the diary up (`?schedule=1`).
  schedule?: boolean;
  presentation: DraftPresentation;
  onClose: () => void;
}) {
  const router = useRouter();
  // Heard where the screen mounts: the look may still be loading when the screen settles.
  const arrived = useArrived();
  const [lookId, setLookId] = useState<string | null>(id === 'new' ? null : id);
  // Her words, when Robes made this draft from them just now: they head its thread.
  const [brief, setBrief] = useState<DraftBrief | null>(null);
  const [details, setDetails] = useState<DetailsOpening | null>(null);
  const query = useApi(
    'looks.get',
    { params: { id: lookId ?? '' } },
    {
      enabled: lookId !== null,
      // Until the picture has landed, renditions and all (pictureLanding), and every found
      // row's crop with it (cropsLanding: they render after the read, tester trial 25 Nov).
      // Never for a look the server says is gone.
      refetchInterval: (q) =>
        !isGone(q.state.error) && (pictureLanding(q.state.data) || cropsLanding(q.state.data))
          ? 3_000
          : false,
    },
  );
  const failed = useShownFailure(query);
  if (lookId === null) {
    return (
      <NewDraft
        {...(pieceId ? { pieceId } : {})}
        {...(day ? { day } : {})}
        {...(job ? { job } : {})}
        {...(from ? { from } : {})}
        fromWish={fromWish}
        pick={pick}
        presentation={presentation}
        onClose={onClose}
        onCreated={(made, said, opening) => {
          if (said) setBrief(said);
          if (opening) setDetails(opening);
          setLookId(made.id);
          // The draft carries on under its own address, in the same sheet.
          router.setParams({ id: made.id });
        }}
      />
    );
  }
  // The failure offers Retry (useShownFailure decides when it takes the screen). On a saved
  // look's page it stands outside SavedShell, which hides the page's back control, so the page's
  // own back stays (Annie, 6 Dec: the line alone, no way out, and she had to quit the app).
  if (failed) {
    const failed = (
      <EmptyState
        title={errorMessage(query.error)}
        action={{ label: ui.retry, onPress: () => void query.refetch() }}
        testID="draft-error"
      />
    );
    if (presentation === 'saved') {
      return <View className="flex-1 justify-center px-6">{failed}</View>;
    }
    return (
      <Shell presentation={presentation} title={copy.title} onClose={onClose} done={null}>
        {failed}
      </Shell>
    );
  }
  if (!query.data) {
    return (
      <Shell presentation={presentation} title={copy.title} onClose={onClose} done={null}>
        <Skeleton width="100%" aspectRatio={4 / 5} />
      </Shell>
    );
  }
  return (
    <DraftBody
      look={query.data}
      forDay={query.data.setId ? query.data.dateHint : (day ?? null)}
      schedule={schedule === true}
      arrived={arrived}
      {...(images ? { images } : {})}
      {...(brief ? { brief } : {})}
      {...(details ? { details } : {})}
      {...(from ? { from } : {})}
      presentation={presentation}
      onClose={onClose}
    />
  );
}

interface Done {
  label: string;
  onPress: () => void;
  disabled: boolean;
}

// The sheet's frame: the 56pt header — × disc, tracked title, ink done disc — over a 0.5pt rule,
// the scrolling body, anything floating over it, and a footer held under the body (the Edit look
// sheet's Update look). On a page (a deep link to /look/:id) it stands bare under the status bar.
// Twin of the web Drawer in @robes/ui.
// The prompt at rest at the look's foot (its box, its closed bar or the sparkle); opened, it is
// a bottom sheet of its own and no part of the shell.
interface ShellDock {
  node: ReactNode;
  // A new look opens scrolled to its foot, so the Rack's card stands clear above the prompt box
  // and never under it (testing, 15 Nov).
  startAtEnd?: boolean;
  // The sparkle stands beside the saved look's one button, in its row (design 2c), rather than
  // floating above it.
  beside?: boolean;
}

function Shell({
  presentation,
  title,
  onClose,
  done,
  over,
  footer,
  dock,
  children,
}: {
  presentation: DraftPresentation;
  title: string;
  onClose: () => void;
  done: Done | null;
  over?: ReactNode;
  footer?: ReactNode;
  dock?: ShellDock | null;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  // The prompt and Update the model ride above the keyboard, never under it.
  const root = useRef<HostInstance>(null);
  const keyboard = useKeyboardOverlap(root);
  // The look scrolls clear of the floating prompt, however tall it stands.
  const [dockHeight, setDockHeight] = useState(0);
  const body = useRef<ScrollViewInstance>(null);
  const atEnd = useRef(false);
  // The drawer's footer (Update look on the Edit look drawer) lifts toasts above it too.
  const sheetFoot = useToastLiftOverFoot(Boolean(footer) && presentation !== 'saved');
  if (presentation === 'saved') {
    return (
      <SavedShell over={over} footer={footer} dock={dock ?? null}>
        {children}
      </SavedShell>
    );
  }
  return (
    <View
      ref={root}
      // Never flattened (FormSheetScreen.tsx): the native sheet must not reach the body's ScrollView.
      collapsable={false}
      className="flex-1 bg-bg"
      style={{ paddingTop: presentation === 'page' ? insets.top : 0, paddingBottom: keyboard }}
      testID="draft-shell"
    >
      {presentation === 'page' ? <Bare /> : null}
      <DrawerHeader
        title={title}
        onClose={onClose}
        closeLabel={copy.close}
        done={done}
        closeTestID="draft-close"
        doneTestID="draft-done"
      />
      <View collapsable={false} className="flex-1">
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          ref={body}
          contentContainerStyle={{ paddingBottom: dock ? dockHeight + 16 : 40 }}
          onContentSizeChange={() => {
            if (!dock?.startAtEnd || atEnd.current || dockHeight === 0) return;
            atEnd.current = true;
            body.current?.scrollToEnd({ animated: false });
          }}
          testID="draft-look"
        >
          {children}
        </ScrollView>
        {/* The prompt floats over the look's foot with no band or rule of its own; only what is
            drawn takes a tap, and the look scrolls under it. */}
        {dock ? (
          <View
            pointerEvents="box-none"
            className="absolute inset-x-0 bottom-0"
            onLayout={(e) => setDockHeight(e.nativeEvent.layout.height)}
            testID="floating-dock"
          >
            {dock.node}
            <View pointerEvents="none" style={{ height: footer ? 0 : insets.bottom }} />
          </View>
        ) : null}
        {over}
      </View>
      {footer ? (
        <View
          ref={sheetFoot.ref}
          onLayout={sheetFoot.measure}
          className="border-hairline bg-bg px-5 pt-3"
          style={{
            borderTopWidth: FINE_EDGE,
            paddingBottom: keyboard ? 12 : Math.max(22, insets.bottom),
          }}
        >
          <PrimaryScope>{footer}</PrimaryScope>
        </View>
      ) : null}
    </View>
  );
}

// A saved look's own page (3e): no header, the photo starts under the status bar with the back
// disc on it; the body runs to the look's one bar, held at the foot (Schedule look). The prompt
// floats over it at rest, the sparkle or its bar just above the look's bar; opened it is a
// bottom sheet of its own over the dimmed look (redline 14 Nov, pins 23 and 25). Web twin:
// draft-look.tsx SavedShell.
function SavedShell({
  over,
  footer,
  dock,
  children,
}: {
  over?: ReactNode;
  footer?: ReactNode;
  dock: ShellDock | null;
  children: ReactNode;
}) {
  useBareScreen();
  const insets = useSafeAreaInsets();
  // The toast rises above the bar while it stands, so an Undo never covers its button or the
  // sparkle beside it.
  const [bar, setBar] = useState(0);
  const barUp = Boolean(footer);
  const foot = useToastLiftOverFoot(barUp);
  const root = useRef<HostInstance>(null);
  const keyboard = useKeyboardOverlap(root);
  // The prompt never covers the look (15 Nov; audit P1): the body ends clear of the bar and the
  // sparkle above it, as measured, so the last Rack row's wears and › and Details' rows show.
  const [dockH, setDockH] = useState(0);
  const floating = dock && !(barUp && dock.beside);
  const clear = (barUp ? bar : insets.bottom) + (floating ? dockH : 0) + 24;
  return (
    <View ref={root} className="flex-1 bg-bg">
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingBottom: Math.max(144, clear) }}
        testID="saved-look"
      >
        {children}
      </ScrollView>
      {barUp ? (
        <View
          className="absolute inset-x-0 bottom-0 flex-row items-center border-hairline bg-bg px-5 pt-3"
          style={{
            gap: 12,
            borderTopWidth: FINE_EDGE,
            paddingBottom: keyboard ? 12 : 22,
            bottom: keyboard,
          }}
          ref={foot.ref}
          onLayout={(e) => {
            setBar(e.nativeEvent.layout.height);
            foot.measure();
          }}
          testID="look-bar"
        >
          {/* Sticky on its band: the one button takes the row, label centred, the sparkle beside
              it (design 2c; Annie, 18 Nov). */}
          <View className="flex-1">
            <PrimaryScope>{footer}</PrimaryScope>
          </View>
          {dock?.beside ? dock.node : null}
        </View>
      ) : null}
      {floating ? (
        <View
          pointerEvents="box-none"
          className="absolute inset-x-0"
          style={{ bottom: barUp ? bar + keyboard : keyboard || insets.bottom }}
          onLayout={(e) => setDockH(e.nativeEvent.layout.height)}
          testID="floating-dock"
        >
          {dock.node}
        </View>
      ) : null}
      {/* After the bar, so a floating sheet sits 8pt above everything (redline 7 Nov). */}
      {over}
    </View>
  );
}

// On a page the StackScreen stands bare: this screen draws its own header.
function Bare() {
  useBareScreen();
  return null;
}

// Before the first piece (/looks/draft/new): her model in its base layer, the add slot and the
// prompt card. The first pieces make the draft, which carries on in the same sheet; words alone
// go to Robes as a brief (the Lookbook's "Where to?", a set of suggestions).
function NewDraft({
  pieceId,
  day,
  job,
  from,
  fromWish = false,
  pick = false,
  presentation,
  onClose,
  onCreated,
}: {
  pieceId?: string;
  // Describe on Home (D22): the day the draft is for; Generate makes that day's one draft.
  day?: string;
  // From pieces: the picker is already up when the sheet opens.
  pick?: boolean;
  // Style a piece: the job her piece's page started, dressing the draft as this opens, and the
  // piece it is styled around (its anchor again if she sends once more after a failure).
  job?: string;
  from?: string;
  fromWish?: boolean;
  presentation: DraftPresentation;
  onClose: () => void;
  // `from`: her brief, and the occasion Robes read in it, when Robes made the draft from it.
  // `opening`: made from the empty Details form, it opens on Details.
  onCreated: (look: Look, from?: DraftBrief, opening?: DetailsOpening) => void;
}) {
  const api = useApiClient();
  const toast = useToast();
  const refresh = useInvalidateLooks();
  const model = useApi('me.model.get');
  const summary = useApi('wardrobe.summary');
  const control = useColor('border-control');
  const owned = summary.data?.total ?? null;
  const hasWardrobe = owned !== null && owned > 0;
  // Her words and sources from the piece's page, when it started the job this follows.
  const [handed] = useState(() => (job ? pieceStart(job) : null));
  const src = useSources(owned, handed?.sources ?? null);
  const [emptyWardrobe, setEmptyWardrobe] = useState(false);
  // The prompt was open when the empty-wardrobe sheet took its place: it comes back after (B7).
  const backToPrompt = useRef(false);
  const [picker, setPicker] = useState<PickerMode | null>(pick ? { add: true } : null);
  const [adding, setAdding] = useState(false);
  const [prompt, setPrompt] = useState('');
  // The prompt's sheet is up and its field has the keyboard.
  const [typing, setTyping] = useState(false);
  // An empty send folds the box to the sparkle (docked prompt K6); the sparkle brings it back.
  const [folded, setFolded] = useState(job !== undefined);
  const [busy, setBusy] = useState(job !== undefined);
  const [full, setFull] = useState<{ input: CreateLookInput; oldest: string } | null>(null);
  const [tab, setTab] = useState<Tab>(TABS[0]);
  // The Details row she tapped before the draft existed; the draft it makes opens on it.
  const detailsOpening = useRef<DetailsOpening | null>(null);

  const create = async (input: CreateLookInput) => {
    setBusy(true);
    try {
      const made = await api.call('looks.create', { input });
      refresh(made);
      onCreated(made, undefined, detailsOpening.current ?? undefined);
    } catch (err) {
      setBusy(false);
      if (!isDraftsFull(err)) {
        toast.show({ message: errorMessage(err) });
        return;
      }
      const drafts = await api
        .call('looks.list', { input: { limit: 60, status: 'draft' } })
        .catch(() => null);
      setFull({ input, oldest: drafts?.items.at(-1)?.name ?? lookbook.draftTile.untitled });
    }
  };
  // Her first detail makes the draft, with no pieces yet; it opens on Details where she was.
  const startFromDetails = (subview: DetailsOpening['subview'], name?: string) => {
    if (busy) return;
    detailsOpening.current = { subview };
    void create({ status: 'draft', pieces: [], ...(name ? { name } : {}) });
  };
  // The first pieces make the draft; a wish from the picker rides as a proposal already hers.
  const start = (pieces: Piece[], wishes: Wish[] = []) =>
    void create({
      status: 'draft',
      pieces: pieces.map((p) => ({ pieceId: p.id })),
      ...(wishes.length
        ? { proposals: wishes.flatMap((w) => (wishRow(w).proposal ? [wishRow(w).proposal] : [])) }
        : {}),
    } as CreateLookInput);
  // Her first picks wait for the picker to have gone before they make the draft: the draft takes
  // this screen's place, and taking a sheet off the screen while iOS is still dismissing it (the
  // dock's coming back the same moment) closed the whole draft, and she was back on Home (19 Nov).
  const [picked, setPicked] = useState<{ pieces: Piece[]; wishes: Wish[] } | null>(null);
  const heldPicks = useRef<{ pieces: Piece[]; wishes: Wish[] } | null>(null);
  const holdPicks = (pieces: Piece[], wishes: Wish[]) => {
    heldPicks.current = { pieces, wishes };
    setPicked(heldPicks.current);
  };
  const makeFromPicks = () => {
    const picks = heldPicks.current;
    if (!picks) return;
    heldPicks.current = null;
    setPicked(null);
    start(picks.pieces, picks.wishes);
  };
  const makeRef = useRef(makeFromPicks);
  makeRef.current = makeFromPicks;
  // Should the sheet never say it has gone, her picks still make the draft.
  useEffect(() => {
    if (!picked) return;
    const t = setTimeout(() => makeRef.current(), PICKS_FALLBACK_MS);
    return () => clearTimeout(t);
  }, [picked]);
  const snap = useSnap((piece) => start([piece]));
  // "Start a look with it" from a piece: the draft opens with that piece on the rack.
  const started = useRef(false);
  useEffect(() => {
    if (pieceId && !started.current) {
      started.current = true;
      void create({ status: 'draft', pieces: [{ pieceId }], anchorPieceId: pieceId });
    }
  });
  // Her words make ONE draft (plan 2026-11-03; look prompt PRD D6, D9), for the day when there is
  // one and for no day when there is not, dressed in the job; the sheet carries on with it as
  // soon as the job has made it. A prompt never deals suggestions to the deck.
  const [weatherOff, setWeatherOff] = useState(false);
  const [waiting, setWaiting] = useState(job !== undefined);
  const [promptJob, setPromptJob] = useState<string | null>(job ?? null);
  // Her words once sent (16 Nov): they leave the box for the conversation above it, Robes at work
  // under them, until the draft opens; a send that fails puts them back in the box.
  const [sent, setSent] = useState<string | null>(handed?.words ?? null);
  const sentRef = useRef<string | null>(handed?.words ?? null);
  const unsend = useCallback(() => {
    const words = sentRef.current;
    sentRef.current = null;
    setSent(null);
    if (words !== null) {
      setPrompt(words);
      setFolded(false);
      setTyping(true);
    }
  }, []);
  // The job ended without a draft: the wait ends with a word.
  const followed = useJobResult(
    promptJob,
    useCallback(
      (job) => {
        if (job.output?.lookIds?.[0]) return;
        setPromptJob(null);
        setWaiting(false);
        setBusy(false);
        unsend();
        toast.show({ message: copy.styleFailed });
      },
      [toast, unsend],
    ),
  );
  const madeId = followed?.output?.lookIds?.[0] ?? null;
  // The pieces Robes chose, named before the Shop has found them (style-piece writes them first).
  const found = followed?.output?.foundPieces ?? [];
  const occasion = followed?.output?.occasion;
  // The draft the job made opens here, once.
  const opening = useRef(false);
  useEffect(() => {
    if (!madeId || opening.current) return;
    opening.current = true;
    void api
      .call('looks.get', { params: { id: madeId } })
      .then((made) => {
        setWaiting(false);
        refresh();
        onCreated(made, {
          words: sent ?? prompt.trim(),
          ...(occasion ? { occasion } : {}),
          sources: src.sources,
          ...(weatherOff ? { weatherOff } : {}),
        });
      })
      .catch((err) => {
        opening.current = false;
        setPromptJob(null);
        setWaiting(false);
        setBusy(false);
        unsend();
        toast.show({ message: errorMessage(err) });
      });
  });
  // The day's place, for the brief.
  const diary = useApi('today.get', undefined, { enabled: day !== undefined });
  const generate = async () => {
    const words = prompt.trim();
    if (words.length < 2 || busy) return;
    // Sent, the dock waits as the sparkle while Robes dresses the look, not an open box over
    // "Dressing it…" (Annie, 18 Nov); the draft's sparkle carries a dot once Robes asks.
    setTyping(false);
    setFolded(true);
    sentRef.current = words;
    setSent(words);
    setPrompt('');
    setBusy(true);
    const tracked = (ok: boolean) =>
      nativeAnalytics.track('prompt_submitted', {
        surface: from ? 'piece' : day ? 'home' : 'create',
        intent: 'words',
        scope: day ? 'day' : 'none',
        ok,
      });
    try {
      const place = day
        ? (diary.data?.diary?.days.find((x) => x.date === day)?.place ?? null)
        : null;
      const { jobId } = await api.call('looks.prompt', {
        input: {
          prompt: words,
          ...(day ? { date: day } : {}),
          draft: true,
          balance: src.balance,
          ...(from ? (fromWish ? { anchorWishId: from } : { anchorPieceId: from }) : {}),
          ...(place && !weatherOff ? { place } : {}),
          ...(day && weatherOff ? { weather: false } : {}),
        },
      });
      tracked(true);
      setPromptJob(jobId);
      setWaiting(true);
    } catch (err) {
      tracked(false);
      setBusy(false);
      unsend();
      toast.show({ message: errorMessage(err) });
    }
  };
  const stand = model.data?.stand?.imageUrl ?? null;
  // The day's place and weather, on the resting box and the open one alike.
  const context = day
    ? {
        context: <DayContext date={day} weatherOff={weatherOff} onWeatherOff={setWeatherOff} />,
      }
    : {};
  // What the resting box and the sheet's box share.
  const box = {
    sources: src.sources,
    onSource: (which: Source) => {
      if (which === 'wardrobe' && src.empty) {
        backToPrompt.current = typing;
        setTyping(false);
        setEmptyWardrobe(true);
      } else src.toggle(which);
    },
    wardrobeEmpty: src.empty,
    placeholders: copy.placeholders,
    value: prompt,
    onChange: setPrompt,
    busy,
  };
  // A photo waits for her yes to Google Gemini (the Agree sheet, presented as the dock steps aside).
  const consent = useAiConsentGate();
  // So do the words she asks with.
  const sendWords = () => {
    if (prompt.trim().length >= 2 && !busy) consent.gate(() => void generate(), 'look');
  };
  // iOS's own sheet steps aside for what this screen presents (useDockYield).
  const dockYield = useDockYield(
    // Picks waiting, or the draft being made from them: the dock stays away until it opens.
    emptyWardrobe ||
      picker !== null ||
      picked !== null ||
      busy ||
      adding ||
      full !== null ||
      consent.asking ||
      snap.refused,
    () => {
      setTyping(false);
      setFolded(true);
    },
  );
  return (
    <Shell
      presentation={presentation}
      title={copy.title}
      onClose={() => dockYield.putAwayThen(onClose)}
      done={{ label: copy.done, onPress: () => undefined, disabled: true }}
      // The prompt box floats at the foot, in thumb reach from the start (look prompt PRD F23); a
      // tap on its line opens the sheet, where she types.
      dock={{
        startAtEnd: true,
        node: (
          <PromptDock
            state={folded ? 'spark' : typing ? 'thread' : 'bar'}
            first={sent === null}
            bare={sent === null}
            line={sent === null ? null : d.dressing}
            working={sent !== null}
            dot={false}
            turns={sent === null ? 0 : 2}
            conversation={
              sent === null ? null : (
                <ThreadLines
                  thread={[
                    { id: 1, who: 'her', text: sent },
                    { id: 2, who: 'work', text: d.dressing },
                  ]}
                  compact
                  {...(day && !weatherOff ? { meta: <DayMeta date={day} /> } : {})}
                />
              )
            }
            onRestore={() => setFolded(false)}
            onExpand={() => setTyping(true)}
            onCollapse={() => setTyping(false)}
            onMinimise={() => {
              setTyping(false);
              setFolded(true);
            }}
            covered={dockYield.covered}
            onSheetUp={dockYield.onSheetUp}
            box={
              <StylingCard
                {...(sent === null ? context : { inline: true })}
                {...box}
                onOpen={() => setTyping(true)}
                onSend={() => (prompt.trim() ? sendWords() : setFolded(true))}
                emptySend="send"
              />
            }
          >
            {/* The box she tapped, her field in focus: its place and weather stay (16 Nov, B1), and go
                under her line once she sends. */}
            <StylingCard
              {...(sent === null ? { ...context, card: true } : { inline: true, boxed: true })}
              {...box}
              autoFocus
              onSend={sendWords}
              emptySend="minimise"
              onEmpty={() => {
                setTyping(false);
                setFolded(true);
              }}
            />
          </PromptDock>
        ),
      }}
    >
      <View className="overflow-hidden bg-surface-sunk">
        {stand ? (
          <Image
            source={stand}
            alt={lookbook.figure.alt}
            contentPosition={PERSON_CROP}
            {...(waiting ? { blurRadius: 5 } : {})}
          />
        ) : model.isPending ? (
          <Skeleton width="100%" aspectRatio={4 / 5} />
        ) : (
          <View className="aspect-[4/5] w-full items-center justify-center bg-surface">
            <Icon name="user" size={160} color={control} />
          </View>
        )}
        {snap.reading ? <ReadingChip /> : null}
        {/* Robes dresses her model as Find the pieces does (Annie, 2 Dec; design 04): the veil,
            the pieces once named, and a progress line, carried on by the draft as it opens. */}
        {waiting ? (
          <DressingVeil
            title={d.dressingModel}
            line={dressingLine(found.map((p) => ({ name: p.label })))}
          />
        ) : null}
      </View>
      <View className="gap-3 px-5 pt-3">
        {/* Details opens before the look has pieces (sheet taps brief, 9 Dec: the tab stayed on
            Pieces and nothing said why). */}
        <Tabs items={TABS} value={tab} onChange={setTab} testID="draft-tabs" />
        {waiting ? (
          <FindingRows pieces={found} />
        ) : tab === TABS[1] ? (
          <LookDetails
            look={NO_DETAILS}
            onTags={() => startFromDetails('tags')}
            onSeasons={() => startFromDetails('seasons')}
            onCaption={(name) => startFromDetails(null, name)}
          />
        ) : (
          <RackCard
            hasWardrobe={hasWardrobe}
            onPress={() => (hasWardrobe ? setPicker({ add: true }) : setAdding(true))}
          />
        )}
      </View>
      <EmptyWardrobeAlert
        open={dockYield.gate(emptyWardrobe)}
        onClose={() => setEmptyWardrobe(false)}
        onClosed={() => {
          if (backToPrompt.current) setTyping(true);
          backToPrompt.current = false;
        }}
        onAdd={() => {
          backToPrompt.current = false;
          setAdding(true);
        }}
      />
      <PiecePicker
        mode={dockYield.gate(picker !== null) ? picker : null}
        onRack={[]}
        onClose={() => setPicker(null)}
        onPick={holdPicks}
        onGone={makeFromPicks}
        onSnap={() => consent.gate(() => void snap.snap())}
        onAddPieces={() => setAdding(true)}
      />
      <AddPiecesSheet
        open={dockYield.gate(adding)}
        onClose={() => setAdding(false)}
        onPhoto={() => void snap.snap()}
        gate={consent.gate}
        draft
      />
      {consent.askWhen(dockYield.gate)}
      <CameraOffAlert open={dockYield.gate(snap.refused)} onClose={snap.dismiss} />
      <AlertDialog
        open={dockYield.gate(full !== null)}
        title={lookbook.drafts.fullTitle}
        {...(full ? { message: lookbook.drafts.fullBody(full.oldest) } : {})}
        actions={[
          {
            label: lookbook.drafts.letGo,
            variant: 'primary',
            onPress: () => {
              const input = full?.input;
              setFull(null);
              if (input) void create({ ...input, letGoOldest: true });
            },
          },
          { label: lookbook.drafts.keep, variant: 'outline', onPress: () => setFull(null) },
        ]}
        onDismiss={() => setFull(null)}
      />
    </Shell>
  );
}

function DraftBody({
  look,
  forDay,
  images,
  brief,
  details,
  from,
  schedule,
  arrived,
  presentation,
  onClose,
}: {
  look: Look;
  forDay: string | null;
  images?: 'add';
  // Her words, when Robes made this draft from them just now (the draft's first send), and the
  // occasion Robes read in them.
  brief?: DraftBrief;
  // Made from the empty Details form: it opens on Details, with the row she tapped.
  details?: DetailsOpening;
  // Style a piece: the piece she goes back to once the draft is saved or let go (the sheet
  // closes onto it).
  from?: string;
  schedule: boolean;
  // The screen has finished coming in (useArrived): no Sheet presents before it.
  arrived: boolean;
  presentation: DraftPresentation;
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  // A saved look is always in edit mode (D17): its changes wait for Update look. A suggestion is
  // too (design "Suggested looks", 23 Nov): the saved look's anatomy, its changes kept by Save
  // look, which saves it. Web twin: draft-look.tsx.
  const suggested = look.status === 'suggested';
  const mode: 'draft' | 'edit' = look.status === 'draft' ? 'draft' : 'edit';
  const letGo = useLetGo(lookbook.discarded);
  const remove = useRemoveLook();
  const refreshDays = useRefreshDayReads();
  const update = useLookDetails(look);
  const model = useApi('me.model.get');
  const summary = useApi('wardrobe.summary');
  const owned = summary.data?.total ?? null;
  const hasWardrobe = owned !== null && owned > 0;
  const src = useSources(owned, brief?.sources ?? null);
  const [emptyWardrobe, setEmptyWardrobe] = useState(false);
  // The prompt was open when the empty-wardrobe sheet took its place: it comes back after (B7).
  const backToPrompt = useRef(false);
  // Her pick on the toggle; until she makes one every look's Rack opens on the list, which
  // carries more than the tiles (Annie, 2 Dec).
  const [pickedLayout, setRackLayout] = useState<WardrobeLayout | null>(null);
  const [adding, setAdding] = useState(false);
  // Left out on New look, the weather stays out of the draft it made (look prompt improvements B4).
  const [weatherOff, setWeatherOff] = useState(brief?.weatherOff === true);
  // A saved look carries no place and no weather, even on a day (look prompt PRD L1, L2): both
  // belong to the day, never to the look.
  const askContext = useAskContext(mode === 'edit' ? null : forDay, weatherOff);
  const adjustRef = useRef<Adjust | null>(null);
  // A photo, her words and a picture of her pieces wait for her yes to Google Gemini.
  const consent = useAiConsentGate();
  const editor = useLookEditor(look, {
    onChange: () => adjustRef.current?.changed(),
    mayDraw: consent.mayDraw,
  });
  const adjust = useAdjust(
    look,
    editor,
    suggested ? 'suggested' : mode === 'edit' ? 'saved' : 'draft',
  );
  adjustRef.current = adjust;
  // Robes asks its one question about the look it just made (look prompt PRD F1, F3).
  const opened = useRef(false);
  // A draft Robes made, opened again, is asked about too: its thumbs are the way to change it or
  // restyle it all, now Dress it again is gone (decision 12).
  // Made from her words, the draft opens while its picture is still drawn: Robes works under her
  // line, and asks once the picture lands (16 Nov).
  // A draft Robes made opens undressed and is dressed on her model at once (Annie, 2 Dec): Robes
  // asks once that picture lands, as it did once a frame landed.
  const robesUndressed =
    mode === 'draft' &&
    look.setId !== null &&
    !look.frame &&
    look.model === null &&
    (look.onModel ?? null) === null &&
    look.pieces.length + look.proposals.length > 0;
  const dressing =
    look.framePending || look.onModel === 'pending' || (robesUndressed && !consent.refused);
  const toAsk = useRef<{ occasion?: string } | null>(null);
  useEffect(() => {
    if (toAsk.current && !dressing) {
      adjust.asks(toAsk.current.occasion);
      toAsk.current = null;
    }
    if (opened.current) return;
    if (brief) {
      opened.current = true;
      adjust.opened(brief.words, brief.occasion, dressing);
      if (dressing) toAsk.current = brief.occasion ? { occasion: brief.occasion } : {};
    } else if (mode === 'draft' && look.setId !== null && !captureDraft) {
      opened.current = true;
      adjust.opened('');
    }
  });
  const fb = copy.feedback;
  // What she tapped after a thumbs down stands for her words (F10).
  const picked = adjust.state.reasons.length > 0 || adjust.state.restyle;
  const lastReason = adjust.state.reasons.at(-1);
  const feedbackHint = adjust.state.restyle
    ? fb.restyle.example
    : lastReason
      ? fb.reasons[lastReason].example
      : adjust.state.verdict === 'down'
        ? fb.placeholderDown
        : adjust.state.verdict === 'ask'
          ? fb.placeholder
          : null;
  // A look from her photograph (Capture PRD 1c): The Rack finds, matches and adds its pieces.
  // Her model is drawn only when she taps the pill on the image (Edit look redesign, 1 Dec), in
  // one picture wearing every piece, filed or not (D1); finding the pieces draws nothing.
  const capture = useCaptureRack(look, editor);
  // A draft from her photograph is the photograph and its rack: no prompt card, no Generate.
  const captureDraft = capture.on && mode === 'draft';
  // The capture rack lists its pieces as they are found: the Rack's controls wait for the rack.
  const capturePieces = capture.on && (captureDraft || capture.stage !== 'rack');
  const api = useApiClient();
  // The found piece whose sheet (03a) is open.
  const [newPiece, setNewPiece] = useState<string | null>(null);
  // The found-piece sheet's choices (Edit look redesign, 1 Dec). Each lands at once behind a toast
  // whose Undo puts the found row back and lets go of what was just filed. Web twin: draft-look.tsx.
  // Found rows on their way to her wardrobe or wishlist, by key, with what their line says.
  const [filing, setFiling] = useState<Record<string, string>>({});
  const markFiling = (key: string, text: string | null) =>
    setFiling(({ [key]: _was, ...rest }) => (text ? { ...rest, [key]: text } : rest));
  const foundToWardrobe = async (row: RackRow) => {
    const capture0 = row.proposal?.capture;
    if (!capture0) return;
    const before = editor.rack.rows;
    markFiling(row.key, d.addingWardrobe);
    try {
      const piece = await api.call('photoReads.piece', {
        params: { id: capture0.readId },
        input: { index: capture0.index },
      });
      capture.match(row.key, piece, 'add');
      toast.show({
        message: copy.capture.sheet.added,
        action: {
          label: ui.undo,
          onPress: () => {
            editor.setRows(before);
            void api.call('wardrobe.delete', { params: { id: piece.id } }).catch(() => undefined);
          },
        },
      });
    } catch (err) {
      toast.show({ message: errorMessage(err) });
    } finally {
      markFiling(row.key, null);
    }
  };
  // Add to wishlist runs Review piece on the found piece (03b), as a photo added on the Wishlist
  // does, with its crop already cut; the wish comes back here as the look comes into view (03c).
  const foundToWishlist = (row: RackRow) => {
    const read = row.proposal?.capture;
    if (!read) return;
    router.push(
      foundHref({ readId: read.readId, index: read.index, key: row.key, lookId: look.id }),
    );
  };
  // A wish handed back from Review piece: the found row becomes it (the filled rose heart), behind
  // a toast whose Undo puts the found row back and lets the wish go.
  useFocusEffect(
    useCallback(() => {
      for (const row of editor.rack.rows) {
        const wish = takeFoundWish(row.key);
        if (!wish) continue;
        const before = editor.rack.rows;
        capture.matchWish(row.key, wish);
        toast.show({
          message: copy.capture.sheet.wished,
          action: {
            label: ui.undo,
            onPress: () => {
              editor.setRows(before);
              void api.call('wishlist.delete', { params: { id: wish.id } }).catch(() => undefined);
            },
          },
        });
      }
    }, [editor, capture, toast, api]),
  );
  // A swipe takes a found piece off the look; Undo in the toast puts it back (D5).
  const removeFound = (key: string) => {
    capture.remove(key);
    toast.show({
      message: copy.capture.sheet.removed,
      flash: true,
      action: { label: ui.undo, onPress: capture.undo },
    });
  };
  useDressOnOpen(look, consent.agreed);
  const leaveSheetFor = useLeaveSheetFor();
  const save = useSaveLook(
    (saved) => {
      // Saved for a day: it is on that day and in the Lookbook, and she goes back to the screen
      // the day was on — the Diary's day (still beneath this sheet, read again on focus) or
      // Home's day, which shows it as the day's card. Else the saved look opens on its page with
      // the diary closed: it rises only from Schedule look (TestFlight 20 Nov).
      if (forDay && dayOrigin() === 'diary') onClose();
      else if (forDay) router.replace({ pathname: '/', params: { day: forDay, saved: saved.id } });
      else if (from) onClose();
      else if (presentation === 'sheet') leaveSheetFor(`/look/${saved.id}`);
      else router.replace(`/look/${saved.id}`);
    },
    'draft',
    () => adjust.changeCount(),
    // From a piece she goes back to it, so the toast says where the look went (handoff §5.4).
    from ? 'plain' : 'named',
  );
  // A suggestion's Save look: her changes kept on it, then saved, its pieces to find filed to her
  // wishlist (the toast says how many), and she goes back to where she found it.
  const keepSuggestion = useSaveLook(
    () => onClose(),
    'suggested',
    () => adjust.changeCount(),
  );
  const [tab, setTab] = useState<Tab>(details ? TABS[1] : TABS[0]);
  const [picker, setPicker] = useState<PickerMode | null>(null);
  const { features } = useFeatures();
  const [subview, setSubview] = useState<'tags' | 'seasons' | 'worn' | null>(null);
  // The row she tapped on the empty Details form rises once the screen is in.
  const detailsRow = useRef(details?.subview ?? null);
  useEffect(() => {
    if (!arrived || !detailsRow.current) return;
    setSubview(detailsRow.current);
    detailsRow.current = null;
  }, [arrived]);
  const diaryAfterWorn = useRef(false);
  // Asked for (`schedule`, Schedule look, Worn's Add a date), it rises once the screen is in.
  const [diaryAsked, setDiary] = useState(schedule);
  const diary = diaryAsked && arrived;
  // Image mode (D19): opened from Home's + it starts on Add a photo.
  // Image mode (D19): opened from Home's + it starts on Add a photo, and so does the Edit look
  // sheet, whose picture is the photo strip (Capture PRD 3.1).
  const stripFirst = images === 'add' || (mode === 'edit' && presentation === 'sheet');
  const [managing, setManaging] = useState(stripFirst);
  const stack = useImageStage(look);
  const [confirm, setConfirm] = useState<'discard' | 'delete' | null>(null);
  const [prompt, setPrompt] = useState('');
  const rows = editor.rack.rows;
  const piecesById = new Map(look.pieces.map((p) => [p.piece.id, p.piece]));
  // A piece swapped or added on a saved look is on her phone only until Update look, so the look
  // doesn't hold it yet: its photograph comes from her wardrobe (Annie, 1 Dec: swapped rows showed
  // an initial). Web twin: draft-look.tsx.
  const wardrobe = useAllPieces();
  const wardrobeById = new Map(wardrobe.pieces.map((p) => [p.id, p]));
  const pieceOf = (id: string) => piecesById.get(id) ?? capture.pieceOf(id) ?? wardrobeById.get(id);
  const wishOf = useWishOf();
  const wishFor = (row: RackRow) => wishOf(row.proposal?.wishlistItemId);
  const imageOf = (row: RackRow) =>
    row.pieceId
      ? pieceOf(row.pieceId)?.image
      : (wishFor(row)?.image ??
        look.proposalImages?.[row.key] ??
        // A piece from the Shop shows the catalogue's own picture.
        shopPictureImage(row.proposal?.picture));
  // Robes' look opens on the tiles and hers on the list; either opens on the list once more than
  // two in five of its pieces have no photograph to tile (Annie, 18 Nov). Read on every render, so
  // wishes that load after the look still count. Web twin: draft-look.tsx.
  const rackLayout = pickedLayout ?? 'list';
  // At rest a row opens its piece (PRD §6.1), a wish its wish; a proposal Robes made has no page.
  const heldProposal = (row: RackRow) =>
    !!row.proposal && look.proposals.some((p) => p.key === row.key);
  const opens = (row: RackRow) => !!row.pieceId || !!wishFor(row) || heldProposal(row);
  const openPiece = (row: RackRow) => {
    if (row.pieceId) router.push({ pathname: '/piece/[id]', params: { id: row.pieceId } });
    else {
      const wish = wishFor(row);
      if (wish) router.push({ pathname: '/wish/[id]', params: { id: wish.id } });
      // A piece Robes picked that the look holds opens as a piece to find until she adds it
      // (ProposalDetail, Annie 24 Nov). Web twin: draft-look.tsx hrefOf.
      else if (heldProposal(row)) {
        router.push({ pathname: '/look-piece/[id]/[key]', params: { id: look.id, key: row.key } });
      }
    }
  };
  const sendOpts = {
    balance: src.balance,
    ...(askContext ? { context: askContext } : {}),
    // An ask that fails puts her words back in the box, unless she has typed again (28 Nov).
    unsend: (words: string) => setPrompt((now) => now || words),
  };
  // A photograph filed from the picker lands where the picker was opened: a swap's takes the row.
  // `addingFor` carries the picker through Add your pieces.
  const snapFor = useRef<PickerMode>({ add: true });
  const addingFor = useRef<PickerMode>({ add: true });
  const snap = useSnap((piece) => {
    const at = snapFor.current;
    if ('swap' in at) editor.swap(at.swap.key, { piece });
    else editor.addAll([piece]);
  });
  const busy =
    adjust.busy || save.isPending || keepSuggestion.isPending || editor.saving || stack.committing;
  const words = prompt.trim();
  // A saved look's edit: anything not yet applied with Update look (D17, D18). Her photographs
  // and the cover are not among them: the strip's ✓ keeps them (keepStrip).
  // Words in the prompt are not among them: the prompt sends and keeps its own changes.
  const pending = mode === 'edit' && (editor.dirty || adjust.stale);
  // A look from her photograph saves at any point but while its pieces are being found (1c.10).
  const finding = capture.on && capture.stage === 'finding';
  const canDone =
    mode === 'draft'
      ? (rows.length > 0 || look.image !== null) && !busy && !finding
      : // A saved look's ✓ is Update look by another name: both wait until something changes
        // (Capture PRD 3.1, 3.5); × leaves.
        pending && !busy;
  // Update look keeps what she changed by hand: her photographs and the cover first, then the
  // rack and a redraw for changed pieces. The cover she chose stays in front; a hidden Robes'
  // picture comes back as the cover (D19).
  // "Look updated" stands once the picture it asked for has landed, never while Robes still
  // draws it (Abby, TestFlight 12 Dec); a change that draws nothing says so at once. Home and the
  // Diary read the look again, so a day's card shows it drawing and then the new picture (Abby:
  // Home kept the old one after Update this look?'s Update look).
  const updatedOn = useRef<{ was: string; seen: boolean } | null>(null);
  const commit = async () => {
    if (!(await stack.commit())) return;
    const was = pictureKey(look);
    if (editor.dirty && !(await editor.update(true))) return;
    src.settle();
    // Not awaited: Update this look?'s Update look leaves at once, as it did.
    void adjust.drawForSave().then((drawing) => {
      refreshDays();
      if (drawing) updatedOn.current = { was, seen: false };
      else toast.show({ message: lookbook.updated, duration: UPDATED_MS });
    });
  };
  const landing = pictureLanding(look);
  useEffect(() => {
    const at = updatedOn.current;
    if (!at) return;
    if (landing) {
      at.seen = true;
      return;
    }
    if (!at.seen && pictureKey(look) === at.was) return;
    updatedOn.current = null;
    toast.show({ message: lookbook.updated, duration: UPDATED_MS });
  });
  const apply = () => {
    if (mode !== 'edit' || busy || !pending) return;
    void commit();
  };
  const saveSuggestion = async () => {
    if (!suggested || busy) return;
    if (editor.dirty && !(await editor.update(true))) return;
    adjust.drawForSave();
    keepSuggestion.mutate({ params: { id: look.id }, input: {} });
  };
  // A saved look's prompt keeps its own change (redline 14 Nov, pin 25): once Robes has answered
  // on the rack, the rack is written and the model wears it, with no button and nothing said.
  // `keeping`: the change is being written, between Robes' answer and the redraw it starts, so
  // Robes is still at work there (25 Nov: Robes' work dropped for that moment and the dock folded
  // twice on one send).
  const [applying, setApplying] = useState<'asked' | 'reading' | 'keeping' | null>(null);
  const keep = async () => {
    if (!(await editor.update(true))) return;
    src.settle();
    adjust.drawNow();
  };
  useEffect(() => {
    if (applying === 'asked' && adjust.busy) setApplying('reading');
    if (applying === 'reading' && !adjust.busy) {
      if (!editor.dirty) {
        setApplying(null);
        return;
      }
      setApplying('keeping');
      void keep().finally(() => setApplying(null));
    }
  });
  const done = () => {
    if (!canDone) return;
    if (mode === 'draft') {
      // A draft's photographs are kept as it is saved.
      void stack.commit().then((ok) => {
        if (!ok) return;
        // A look from her photograph is drawn only once its pieces were found (D1); after
        // that, Save draws what is behind as it does for any draft.
        if (!capture.on || (look.onModel ?? null) !== null) adjust.drawForSave();
        save.mutate({ params: { id: look.id }, input: forDay ? { date: forDay } : {} });
      });
      return;
    }
    apply();
  };
  // The strip's ✓ (design "Add a photo to a look"): the card in focus goes in front. A saved
  // look keeps its photographs and cover there and then, never waiting for Update look; a
  // draft's are kept as it is saved.
  const keepStrip = (front: StageCard | null) => {
    const next = front ? stageInFront(stack.stage, front) : stack.stage;
    if (mode === 'draft') {
      stack.update(() => next);
      setManaging(false);
      return;
    }
    void stack.commit(next).then((ok) => {
      if (ok) setManaging(false);
    });
  };
  const close = () => {
    // A strip left open without its ✓ still asks, so a photo she added is never lost unasked.
    if (mode === 'edit' && !pending && !stack.changed) {
      onClose();
      return;
    }
    // A draft from her photograph writes every change as she makes it and stays a draft, her
    // photo kept whether or not she found its pieces: back never asks (Edit look redesign 01,
    // 1 Dec; supersedes PRD 1c.10's letting an untouched photo go).
    if (captureDraft && !stack.changed) {
      onClose();
      return;
    }
    setConfirm('discard');
  };
  // Leaving a saved look or a suggestion with changes waiting (Annie, 1 Dec): Update look (Save
  // look on a suggestion) keeps them and draws her model in one tap, then leaves.
  const keepAndLeave = async () => {
    setConfirm(null);
    if (suggested) {
      await saveSuggestion();
      return;
    }
    await commit();
    onClose();
  };
  const discard = () => {
    setConfirm(null);
    if (mode === 'edit') {
      setPrompt('');
      editor.discard();
      stack.reset();
      onClose();
      return;
    }
    letGo(look.id);
    if (forDay && dayOrigin() !== 'diary') {
      router.replace({ pathname: '/', params: { day: forDay } });
    } else onClose();
  };
  const del = () => {
    setConfirm(null);
    remove.mutate({ params: { id: look.id } });
    router.replace(suggested ? '/looks?tab=suggested' : '/looks');
  };
  // The box's send (look prompt PRD P2): her words go through the thread and the picture is drawn
  // once the rack is answered. The drawer stays open on the conversation, capped so the look shows
  // above it (look prompt improvements B6, Annie 16 Nov).
  const generate = () => {
    if (busy || (!words && !picked)) return;
    adjust.send(words, { ...sendOpts, draw: true });
    setPrompt('');
  };
  // A saved look's send asks, and what Robes changes is kept and drawn as it lands.
  const ask = () => {
    if (busy || (!words && !picked) || rows.length === 0) return;
    if (adjust.send(words, sendOpts)) setApplying('asked');
    setPrompt('');
  };
  // A draft's model wears the rack as she builds it (Annie, 16 Nov): pieces added, swapped or
  // taken off by hand dress it at once, the picks of one moment in one picture, and a draft that
  // has pieces but no picture yet is dressed as it opens. Not while a picture is being drawn, nor
  // again after one failed; Robes' own photograph is the picture of a look it made. A captured
  // draft is drawn only when she taps its pill (`capturePill`, Edit look redesign 1 Dec): Dress
  // your model, then Update model after a piece is removed, swapped or added. Filing a found piece
  // changes nothing it wears, so it raises nothing. Before its first picture her photograph is its
  // only one. A saved look's changes still wait for Update look (D17).
  const handBuilt = mode === 'draft' && !captureDraft && !look.frame && rows.length > 0;
  const undressed = look.model === null && (look.onModel ?? null) === null;
  // A look Robes framed — a suggestion, saved or not — that she hasn't dressed on her model yet
  // carries Dress your model too (Annie, 1 Dec; Q18). A draft Robes made is already dressed on her
  // model, in the pieces it chose: it shows that one picture, never a second (Annie, 2 Dec).
  const robesShot =
    !captureDraft && look.status !== 'draft' && look.frame && !look.shot && rows.length > 0;
  // Her pieces are on the look and it is not drawn, because she has not said yes to Google Gemini:
  // the pill stands so the picture is one tap and her yes away (Annie, 17 Dec 2026).
  const unasked =
    consent.refused &&
    !captureDraft &&
    !look.frame &&
    rows.length > 0 &&
    !(mode === 'edit' && editor.dirty) &&
    !adjust.busy &&
    look.onModel !== 'pending' &&
    (undressed || adjust.stale);
  // A look from her photograph, a draft or saved (the onboarding's saved looks, Liberty 17 Dec),
  // carries Dress your model until her model is drawn; only a draft carries Update model.
  const photoLook = capture.on && !robesShot;
  const asked = photoLook
    ? capturePill({
        rows: rows.length,
        drawn: !undressed,
        drawing: adjust.busy || look.onModel === 'pending',
        stale: adjust.stale,
        saved: !captureDraft,
        waiting: editor.dirty,
      })
    : robesShot && !adjust.busy && look.onModel !== 'pending' && !look.framePending
      ? ('dress' as const)
      : null;
  const pill = asked ?? (unasked ? (undressed ? ('dress' as const) : ('update' as const)) : null);
  const toDress =
    handBuilt && !adjust.busy && look.onModel !== 'pending' && (adjust.stale || undressed);
  // Not styled right draws the picture again, so it waits for her yes too.
  const feedback = {
    ...adjust,
    redrawPicture: () => consent.gate(adjust.redrawPicture, 'look'),
  };
  const askedToDraw = useRef(false);
  // Another sheet is up: the ask for her yes waits until it has gone.
  const covered =
    emptyWardrobe ||
    picker !== null ||
    newPiece !== null ||
    adding ||
    subview !== null ||
    diary ||
    managing ||
    confirm !== null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another pick restarts the wait
  useEffect(() => {
    if (!toDress || (consent.refused && (askedToDraw.current || covered))) return;
    // A draft Robes made is dressed at once: nothing she picks is settling.
    const t = setTimeout(
      () => {
        if (consent.mayDraw()) {
          adjustRef.current?.dress();
          return;
        }
        // Asked once while the look is open; her yes brings this effect back to dress it. Closed,
        // the look stands undrawn and the pill asks.
        askedToDraw.current = true;
        consent.gate(() => undefined, 'look');
      },
      robesUndressed ? 0 : DRESS_SETTLE_MS,
    );
    return () => clearTimeout(t);
  }, [toDress, adjust.badge, consent.refused, covered]);
  const dialog: { title: string; message: string; actions: AlertDialogAction[] } | null =
    confirm === 'delete'
      ? {
          title: lookbook.savedLook.deleteTitle,
          message: suggested ? lookbook.suggestedLook.deleteBody : lookbook.savedLook.deleteBody,
          actions: [
            { label: lookbook.savedLook.delete, variant: 'danger', onPress: del },
            { label: lookbook.savedLook.cancel, variant: 'quiet', onPress: () => setConfirm(null) },
          ],
        }
      : confirm === 'discard' && mode === 'edit'
        ? {
            title: suggested ? copy.leaveSuggested.title : copy.leaveEdit.title,
            message: copy.leaveEdit.body,
            actions: [
              {
                label: suggested ? copy.leaveSuggested.save : copy.leaveEdit.update,
                variant: 'primary',
                onPress: () => void keepAndLeave(),
              },
              { label: copy.leaveEdit.discard, variant: 'outline', onPress: discard },
              { label: copy.leaveEdit.keep, variant: 'quiet', onPress: () => setConfirm(null) },
            ],
          }
        : confirm === 'discard'
          ? {
              title: captureDraft ? copy.capture.discard.title : copy.discard.title,
              message: captureDraft ? copy.capture.discard.body : copy.discard.body,
              actions: [
                { label: copy.discard.discard, variant: 'primary', onPress: discard },
                { label: copy.discard.keep, variant: 'outline', onPress: () => setConfirm(null) },
                ...(mode === 'draft'
                  ? [{ label: copy.discard.later, variant: 'quiet' as const, onPress: onClose }]
                  : []),
              ],
            }
          : null;
  // The rows: a piece found in her photograph and not filed yet is a CaptureRow; every other is
  // the look's own row (a filed piece of a captured draft opens its piece and shows its wears).
  // A row Robes swapped from the prompt: what it replaced, and its Undo (the swapped card).
  const swappedOf = (row: RackRow) => {
    const was = editor.rack.edits[row.key]?.was;
    return was
      ? {
          swappedFor: {
            name: was.name,
            image: imageOf(was) ?? null,
            onUndo: () => editor.undoSwap(row.key),
          },
        }
      : {};
  };
  const rackRows = rows.map((row) =>
    isCaptureRow(row) ? (
      <CaptureRow
        key={row.key}
        row={row}
        capture={capture}
        onFile={() => setNewPiece(row.key)}
        onRemove={() => removeFound(row.key)}
        adding={filing[row.key] ?? null}
      />
    ) : (
      <RackRowCard
        key={row.key}
        row={row}
        image={imageOf(row)}
        styled={editor.rack.styling[row.key]}
        // No pencil (Edit look redesign, 1 Dec): every row carries its one action at rest — the
        // swap hanger on her piece, the heart on a piece to find — swipes off the look, and opens
        // its piece.
        {...(row.proposal ? { onWish: () => editor.wish(row.key) } : {})}
        {...(row.pieceId
          ? {
              onSwap: () =>
                setPicker({
                  swap: { key: row.key, name: row.name, category: row.category },
                }),
            }
          : {})}
        onRemove={() => editor.remove(row.key)}
        {...(opens(row) ? { onOpen: () => openPiece(row) } : {})}
        {...swappedOf(row)}
      />
    ),
  );
  // The docked prompt (docked prompt PRD K1–K9): the sparkle, the bar or the open thread. A draft
  // waiting for her words opens at the bar (K2); one she is building by hand (no set and no brief:
  // Robes made none of it) rests as the sparkle,
  // so the bar never covers the rack she is working on (Annie, 18 Nov); a saved look rests as the
  // sparkle. A thumbs up, or an empty send, folds it to the sparkle (K6); a thumbs down opens the
  // thread on what to change; the grabber, the field line and the close move between the bar and
  // the thread, and a tap on the dimmed look folds the thread (K8). Web twin: draft-look.tsx.
  const verdict = adjust.state.verdict;
  const dockContext = mode === 'draft' ? 'draft' : 'saved';
  const [dockState, setDockState] = useState<DockState>(() =>
    // Opened from her sent words, Robes is dressing it or about to ask: the sparkle, whose dot says
    // when (Annie, 18 Nov). Built by hand, the sparkle too; otherwise the bar (K2).
    brief !== undefined || (handBuilt && look.setId === null) ? 'spark' : dockStart(dockContext),
  );
  const move = (m: DockMove) => setDockState((from) => dockNext(from, m));
  const dockYield = useDockYield(
    emptyWardrobe ||
      picker !== null ||
      newPiece !== null ||
      adding ||
      subview !== null ||
      diary ||
      dialog !== null ||
      consent.asking ||
      snap.refused,
    () => setDockState('spark'),
  );
  const dockWas = useRef(dockState);
  useEffect(() => {
    if (dockWas.current === dockState) return;
    nativeAnalytics.track('dock_state_changed', {
      from: dockWas.current,
      to: dockState,
      context: dockContext,
    });
    dockWas.current = dockState;
  }, [dockState, dockContext]);
  // A draft that opens while Robes still draws its picture waits as the sparkle, not an open box
  // over "Dressing it…"; its dot says when Robes asks how it feels (Annie, 18 Nov). Later redraws
  // keep the dock where she left it.
  const [openedDressing] = useState(() => mode === 'draft' && dressing);
  const firstDress = openedDressing && dressing;
  useEffect(() => {
    if (firstDress) setDockState('spark');
  }, [firstDress]);
  // On a saved look her send keeps the prompt open on Robes at work, at the bar or the thread she
  // sent from, and Robes' question about the change, asked as its picture lands, folds either to
  // the sparkle with the redraw, its dot holding the question; Robes' words alone keep it open on
  // them (Annie, 26 Nov, D6). Put away by her while Robes works, the dot says when it has answered.
  const question = adjust.state.question;
  useEffect(() => {
    if (question !== null) setDockState((from) => dockNext(from, 'answered', dockContext));
  }, [question, dockContext]);
  // A piece she removes, swaps or adds by hand folds the prompt, so Update look shows at the foot
  // (Abby, TestFlight 12 Dec: with the bar up it was never drawn, and she looked for a way to
  // redraw). A change Robes is keeping from the prompt is not hers by hand.
  const handEdit = mode === 'edit' && editor.dirty && applying === null;
  useEffect(() => {
    if (handEdit) setDockState((from) => dockNext(from, 'minimise'));
  }, [handEdit]);
  const [unread, setUnread] = useState(false);
  const dockNow = useRef(dockState);
  dockNow.current = dockState;
  const turnCount = adjust.state.thread.length;
  const lastWho = adjust.state.thread.at(-1)?.who;
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new turn is checked
  useEffect(() => {
    if (
      mode !== 'draft' &&
      dockNow.current === 'spark' &&
      (lastWho === 'robes' || lastWho === 'filed')
    )
      setUnread(true);
  }, [turnCount, lastWho, mode]);
  useEffect(() => {
    if (dockState !== 'spark') setUnread(false);
  }, [dockState]);
  useEffect(() => {
    if (verdict === 'up') setDockState((from) => dockNext(from, 'minimise'));
    if (verdict === 'down') setDockState((from) => dockNext(dockNext(from, 'restore'), 'expand'));
  }, [verdict]);
  const hasThread = adjust.state.thread.length > 0 || adjust.state.question !== null;
  const lastLine = adjust.state.thread.at(-1);
  // While her change is written, before its redraw starts, Robes is still dressing it.
  const keeping = applying === 'keeping' && lastLine?.who !== 'work';
  const working = lastLine?.who === 'work' || keeping;
  const said =
    (lastLine?.who === 'robes' || lastLine?.who === 'filed') && lastLine.text !== d.modelDone
      ? lastLine
      : null;
  // Her first send carries the day's place and weather into the conversation (pin 13).
  const briefed = adjust.state.thread.some((l) => l.who === 'her');
  const dayContext = forDay && mode === 'draft' ? forDay : null;
  const screen = useWindowDimensions();
  // Before her first send on a draft the sheet holds the box she tapped, place and weather and
  // all, under no title (Prompt states; 16 Nov, B1).
  const pre = mode === 'draft' && !hasThread;
  const context =
    dayContext && !briefed
      ? {
          context: (
            <DayContext date={dayContext} weatherOff={weatherOff} onWeatherOff={setWeatherOff} />
          ),
        }
      : {};
  // What the resting box and the sheet's box share.
  const box = {
    sources: src.sources,
    onSource: (which: Source) => {
      if (which === 'wardrobe' && src.empty) {
        backToPrompt.current = dockState === 'thread';
        move('collapse');
        setEmptyWardrobe(true);
      } else src.toggle(which);
    },
    wardrobeEmpty: src.empty,
    ...(feedbackHint
      ? { placeholder: feedbackHint }
      : hasThread
        ? { placeholders: copy.placeholdersAfter }
        : mode === 'edit'
          ? { placeholder: copy.savedPlaceholder }
          : { placeholders: copy.placeholders }),
    value: prompt,
    onChange: setPrompt,
    busy,
  };
  // Her words wait for her yes to Google Gemini, as a photo does.
  const send = () => {
    if (!busy && (words || picked)) consent.gate(mode === 'edit' ? ask : generate, 'look');
  };
  // On the saved look's page the resting sparkle stands beside its one button (design 2c), while
  // that button stands (not while a prompt change is being kept).
  const besideButton = presentation === 'saved' && dockState === 'spark' && applying === null;
  // The look's pieces for Which piece? (Q6), in the thread and on the bar alike; never its anchor,
  // which no change through the prompt takes.
  const whichPieces = changeableRows(rows, look.anchor?.id).map((r) => ({
    key: r.key,
    name: nameNoBrand(r.name, r.brand),
    image: imageOf(r) ?? null,
  }));
  const dockNode = captureDraft ? null : (
    <PromptDock
      state={dockState}
      first={!hasThread}
      line={
        keeping
          ? d.dressing
          : working
            ? (lastLine?.text ?? null)
            : verdict === 'down'
              ? fb.change
              : (adjust.state.question ?? said?.text ?? null)
      }
      working={working}
      thumbs={verdict === 'ask' ? <Thumbs adjust={adjust} /> : null}
      answers={
        verdict !== 'down' ? null : (
          <Answers
            adjust={feedback}
            weather={askContext !== undefined}
            canRestyle={mode === 'draft' && adjust.canRedress}
            pieces={whichPieces}
          />
        )
      }
      dot={dockDot(dockState, adjust.state) || (dockState === 'spark' && unread)}
      beside={besideButton}
      turns={adjust.state.thread.length + (adjust.state.question ? 1 : 0)}
      maxHeight={Math.round(screen.height * 0.4)}
      conversation={
        hasThread ? (
          <>
            <ThreadLines
              thread={adjust.state.thread}
              compact
              {...(dayContext && !weatherOff ? { meta: <DayMeta date={dayContext} /> } : {})}
            />
            <Feedback
              adjust={feedback}
              weather={askContext !== undefined}
              canRestyle={mode === 'draft' && adjust.canRedress}
              pieces={whichPieces}
            />
          </>
        ) : null
      }
      onRestore={() => move('restore')}
      onExpand={() => move('expand')}
      onCollapse={() => move('collapse')}
      onMinimise={() => move('minimise')}
      covered={dockYield.covered}
      onSheetUp={dockYield.onSheetUp}
      bare={pre}
      box={
        <StylingCard
          {...(hasThread ? { inline: true } : context)}
          {...box}
          tokens={<FeedbackTokens adjust={adjust} />}
          onOpen={() => move('expand')}
          onSend={() => (words || picked ? send() : move('minimise'))}
          emptySend="send"
        />
      }
    >
      <StylingCard
        {...(pre ? { ...context, card: true } : { inline: true, boxed: true })}
        {...box}
        autoFocus={verdict !== 'down'}
        tokens={<FeedbackTokens adjust={adjust} />}
        {...(picked ? { emptySend: 'send' as const } : { emptySend: 'minimise' as const })}
        onEmpty={() => move('minimise')}
        onSend={send}
      />
    </PromptDock>
  );
  const dock = dockNode ? { node: dockNode, ...(besideButton ? { beside: true } : {}) } : null;
  // While the prompt is open or keeping its change there is no button at all (pin 25).
  const noButton = mode === 'edit' && (dockState !== 'spark' || applying !== null);
  const footButton =
    noButton ? undefined : // A saved look's one button (PRD rev 3 §6.1): Schedule look at rest, Update look while a
    // hand edit waits — never both.
    suggested ? (
      // A suggestion's one button (design "Suggested looks" 03): Save look, her changes and all.
      <Button
        onPress={() => void saveSuggestion()}
        disabled={busy}
        icon="bookmark"
        testID="save-suggestion"
      >
        {lookbook.suggestedLook.save}
      </Button>
    ) : mode === 'edit' && !pending ? (
      // At rest a saved look's foot is Schedule look, on its page and in the Edit look drawer
      // alike: Update look shows only once something has changed (Annie, 1 Dec; no greyed button).
      <Button onPress={() => setDiary(true)} testID="schedule-look">
        {lookbook.savedLook.schedule}
      </Button>
    ) : mode === 'edit' ? (
      // The Edit look sheet's one accept (3k): she stays to see it land.
      <Button onPress={apply} disabled={!pending || busy} icon="refresh" testID="update-look">
        {copy.update}
      </Button>
    ) : undefined;
  return (
    <Shell
      presentation={presentation}
      title={mode === 'edit' ? copy.editTitle : copy.title}
      onClose={() => dockYield.putAwayThen(close)}
      // One confirm per screen (audit P1): Edit look's accept is Update look at the foot, so its
      // header carries no ✓; a draft keeps the header ✓ that saves it.
      done={
        mode === 'edit'
          ? null
          : { label: copy.done, onPress: () => dockYield.putAwayThen(done), disabled: !canDone }
      }
      {...(footButton ? { footer: footButton } : {})}
      dock={dock}
    >
      {managing ? (
        <ImageManager
          look={look}
          stage={stack.stage}
          onStage={stack.update}
          onDone={keepStrip}
          busy={stack.committing}
          focusAdd={stripFirst}
          gate={consent.gate}
          {...(presentation === 'saved' ? { onBack: close } : {})}
        />
      ) : (
        <DraftPhoto
          look={look}
          model={model.data}
          modelPending={model.isPending}
          stale={adjust.stale}
          // Under the veil from the moment a draft Robes made opens, before its draw is asked for.
          redressing={
            (adjust.busy && !adjust.state.asking) || (toDress && robesUndressed && !consent.refused)
          }
          {...(capture.on || look.frame || (look.status === 'draft' && look.setId !== null)
            ? { dressingTitle: d.dressingModel, dressingLine: dressingLine(rows) }
            : {})}
          finding={capture.on && capture.stage === 'finding'}
          {...(pill
            ? {
                pill: {
                  kind: pill,
                  onPress: () =>
                    consent.gate(() => {
                      if (robesShot) {
                        // Robes' shot: drawn on her; her model leads once it lands (Q16).
                        void editor
                          .dressOnHer()
                          .catch((err) => toast.show({ message: errorMessage(err) }));
                        return;
                      }
                      // Her model goes into the frame as it lands (Annie, 1 Dec): it becomes the
                      // record, and her photo stays a card in the stack. Until it lands the server
                      // shows her photo.
                      if (photoLook && look.record === 'photo') {
                        update.mutate({ params: { id: look.id }, input: { record: 'model' } });
                      }
                      adjustRef.current?.dress();
                    }, 'look'),
                  // Above "Suggested by Robes" on a suggestion's photograph.
                  raised: !!suggested,
                },
              }
            : {})}
          chip={snap.reading ? lookbook.figure.reading : null}
          pronoun={pronoun(model.data)}
          // A suggestion's pill says whose it is. Its picture is Robes' alone until she dresses it
          // on her model; from then it carries the image stack as a saved look does, her model in
          // front and Robes' shot beside it (Annie, 2 Dec).
          {...(suggested ? { signed: lookbook.suggestedTile.by } : {})}
          {...(!suggested || look.shot ? { onImages: () => setManaging(true) } : {})}
          onRetry={() => consent.gate(adjust.updateModel, 'look')}
          stage={stack.stage}
          {...(presentation === 'saved' ? { onBack: close } : {})}
        />
      )}
      <View className="gap-3 px-5 pt-3">
        <Tabs
          items={TABS}
          value={tab}
          onChange={setTab}
          trailing={
            tab === TABS[0] && rows.length > 0 && !capturePieces ? (
              <LayoutToggle layout={rackLayout} onLayout={setRackLayout} />
            ) : undefined
          }
          testID="draft-tabs"
        />
        {tab === TABS[0] ? (
          <View className="gap-3" testID="pieces-tab">
            {capturePieces ? (
              <CapturePieces look={look} capture={capture}>
                {rackRows}
              </CapturePieces>
            ) : (
              <Rack
                rows={rows}
                imageOf={imageOf}
                layout={rackLayout}
                hasWardrobe={hasWardrobe}
                onAdd={() => {
                  addingFor.current = { add: true };
                  if (hasWardrobe) setPicker({ add: true });
                  else setAdding(true);
                }}
                onOpen={openPiece}
                onList={() => setRackLayout('list')}
              >
                {rackRows}
              </Rack>
            )}
            {/* How was this look? (Annie, 24 Nov): her verdict on what Robes suggested is kept in
                her style memory; Not quite asks why, then lets the look go. */}
            {suggested ? <LookVerdict look={look} onLetGo={del} /> : null}
          </View>
        ) : (
          <View className="gap-3">
            <LookDetails
              look={look}
              onTags={() => setSubview('tags')}
              onSeasons={() => setSubview('seasons')}
              // A draft has no wears (Q5); a saved look's Worn row opens WornView.
              {...(mode === 'edit' && !suggested ? { onWorn: () => setSubview('worn') } : {})}
              // The Caption is the name (D16); a suggestion stays suggested.
              onCaption={(name) =>
                update.mutate({
                  params: { id: look.id },
                  input: suggested ? { name, keepSuggested: true } : { name },
                })
              }
            />
            {mode === 'edit' ? (
              // Delete (D9), asked first. Felix keeps both reds off text: the link is ink-soft and
              // underlined, and danger fills only the confirm's Delete (redline 7 Nov).
              <Pressable
                accessibilityRole="button"
                onPress={() => setConfirm('delete')}
                className="min-h-11 justify-center self-start"
                testID="delete-look"
              >
                <Text size="small" tone="muted" style={{ textDecorationLine: 'underline' }}>
                  {copy.delete}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </View>
      <EmptyWardrobeAlert
        open={dockYield.gate(emptyWardrobe)}
        onClose={() => setEmptyWardrobe(false)}
        onClosed={() => {
          if (backToPrompt.current) move('expand');
          backToPrompt.current = false;
        }}
        onAdd={() => {
          backToPrompt.current = false;
          addingFor.current = { add: true };
          setAdding(true);
        }}
      />
      <PiecePicker
        mode={dockYield.gate(picker !== null) ? picker : null}
        onRack={onRackIds(rows)}
        onClose={() => setPicker(null)}
        onPick={(pieces, wishes) => {
          if (!picker) return;
          if ('swap' in picker) {
            const [piece] = pieces;
            const [wish] = wishes;
            if (piece) editor.swap(picker.swap.key, { piece });
            else if (wish) editor.swap(picker.swap.key, { wish });
            return;
          }
          editor.addAll(pieces, wishes);
        }}
        shop
        onSnap={() => {
          snapFor.current = picker ?? { add: true };
          consent.gate(() => void snap.snap());
        }}
        onAddPieces={() => {
          addingFor.current = picker ?? { add: true };
          setAdding(true);
        }}
      />
      <FoundSheet
        row={
          dockYield.gate(newPiece !== null) ? (rows.find((r) => r.key === newPiece) ?? null) : null
        }
        capture={capture}
        onClose={() => setNewPiece(null)}
        onWardrobe={(row) => void foundToWardrobe(row)}
        onWishlist={foundToWishlist}
        {...(features.shop
          ? {
              onShop: (row: RackRow) =>
                setPicker({
                  swap: { key: row.key, name: row.name, category: row.category },
                  shop: shopAskOf(row),
                }),
            }
          : {})}
        onSwap={(row) =>
          setPicker({ swap: { key: row.key, name: row.name, category: row.category } })
        }
      />
      <AddPiecesSheet
        open={dockYield.gate(adding)}
        onClose={() => setAdding(false)}
        onPhoto={() => {
          snapFor.current = addingFor.current;
          addingFor.current = { add: true };
          void snap.snap();
        }}
        gate={consent.gate}
        draft
      />
      {consent.askWhen(dockYield.gate)}
      <CameraOffAlert open={dockYield.gate(snap.refused)} onClose={snap.dismiss} />
      <TagsView
        look={look}
        open={dockYield.gate(subview === 'tags')}
        onBack={() => setSubview(null)}
      />
      <SeasonsView
        look={look}
        open={dockYield.gate(subview === 'seasons')}
        onBack={() => setSubview(null)}
      />
      {mode === 'edit' ? (
        <>
          <WornView
            look={look}
            open={dockYield.gate(subview === 'worn')}
            onBack={() => setSubview(null)}
            // iOS presents nothing over a sheet still leaving: the diary rises once Worn has gone.
            onAddDate={() => {
              diaryAfterWorn.current = true;
              setSubview(null);
            }}
            onClosed={() => {
              if (!diaryAfterWorn.current) return;
              diaryAfterWorn.current = false;
              setDiary(true);
            }}
          />
          <DiarySheet look={dockYield.gate(diary) ? look : null} onClose={() => setDiary(false)} />
        </>
      ) : null}
      <AlertDialog
        open={dockYield.gate(dialog !== null)}
        title={dialog?.title ?? ''}
        {...(dialog ? { message: dialog.message } : {})}
        actions={dialog?.actions ?? []}
        onDismiss={() => setConfirm(null)}
        testID="draft-confirm"
      />
    </Shell>
  );
}

function ReadingChip() {
  return (
    <View pointerEvents="none" className="absolute inset-x-0 items-center" style={{ top: '44%' }}>
      <View accessibilityLiveRegion="polite" className="rounded-pill bg-bg px-4 py-2">
        <Text size="caption" className="uppercase tracking-widest">
          {lookbook.figure.reading}
        </Text>
      </View>
    </View>
  );
}

// The picture: Robes' frame or her model wearing the rack — the model's base layer before
// anything is drawn — full-bleed at 4:5 on `cream-100`. Stale (dimmed, with the count it is
// behind) until she asks; scanned while it is drawn; the image stack bottom-right opens the
// ImageManager. It carries no styling control: changes go through the prompt (docked prompt M1).
// On the saved look's page (3e) it
// starts under the status bar with the back disc top-left.
function DraftPhoto({
  look,
  model,
  modelPending,
  stale,
  redressing,
  dressingTitle,
  dressingLine: piecesLine,
  finding = false,
  pill,
  chip,
  pronoun,
  onImages,
  signed,
  onRetry,
  onBack,
  stage,
}: {
  look: Look;
  model: Model | undefined;
  modelPending: boolean;
  stale: boolean;
  redressing: boolean;
  // A photo draft while her model is drawn: "Dressing your model" over the pieces it wears
  // (design 04), in place of the turning lines.
  dressingTitle?: string;
  dressingLine?: string;
  // Find the pieces is reading her photo (design 02): the photo softened under the veil.
  finding?: boolean;
  // A photo draft's one pill at the image's foot (Edit look redesign 1 Dec).
  pill?: { kind: 'dress' | 'update'; onPress: () => void; raised?: boolean };
  chip: string | null;
  pronoun: string;
  // The image stack's door to the ImageManager; a suggestion has none.
  onImages?: () => void;
  // A suggestion's pill bottom-left: Suggested by Robes.
  signed?: string;
  // "Couldn't dress her · Try again": draws the picture once more.
  onRetry: () => void;
  onBack?: () => void;
  // What she has done in image mode and not yet applied: its front card shows here.
  stage: ImageStage;
}) {
  const { width } = useWindowDimensions();
  const base = lookStack(look);
  const staged = stageChanged(base, stage) ? stageFront(base, stage) : null;
  const control = useColor('border-control');
  const ink = useColor('ink');
  const insets = useSafeAreaInsets();
  // Under the status bar on the saved look's page; under the sheet's header elsewhere.
  const top = (onBack ? insets.top : 0) + 12;
  const own = look.photo !== null && look.record === 'photo';
  const image = own
    ? look.image
    : (look.image ?? (look.model?.status === 'ready' ? look.model : null));
  // The last picture drawn stays up, dimmed, while the rack has moved on and the next is drawn
  // (redline 14 Nov): the look never falls back to the bare model between two pictures.
  // A picture still being made is on the look before it can be shown (its renditions come
  // later), so "drawn" means there is something to show, never merely that an image is named.
  const drawn = renditionUri(image, 720) ? image : null;
  const last = useRef<{ id: string; image: NonNullable<typeof image> } | null>(null);
  if (drawn) last.current = { id: look.id, image: drawn };
  const held = !drawn && !own && last.current?.id === look.id ? last.current.image : null;
  const shown = drawn ?? held;
  // Her own photograph, just taken: shown from the file on her phone until its renditions are made
  // (Annie, 1 Dec: a new capture opened on the bare model for seconds), never the model's stand.
  const uri = renditionUri(shown, 720) ?? (own && image ? localPhoto(image.assetId) : null);
  const stand = model?.stand?.imageUrl ?? (model?.filed ? model.cell.imageUrl : null);
  const drawing = look.framePending || look.onModel === 'pending' || redressing;
  const line = useDressingLine(
    look.pieces.length || look.setId ? d.linesAgain : d.linesFirst,
    drawing,
  );
  const failed = !drawing && look.onModel === 'failed' && !own;
  return (
    <View className="overflow-hidden bg-surface-sunk" testID="draft-photo">
      <View
        style={{ opacity: drawing && !dressingTitle ? 0.6 : stale || held ? 0.8 : 1 }}
        testID={stale && !drawing ? 'draft-picture-stale' : 'draft-picture'}
      >
        {staged ? (
          <CardPicture
            look={look}
            card={staged}
            alt={staged.kind === 'robes' ? lookbook.savedLook.manager.robes : look.name}
            width={width}
          />
        ) : look.frame && !own ? (
          <LookPicture look={look} />
        ) : uri ? (
          <Image
            source={uri}
            alt={looksCopy.page.imageAlt(look.name)}
            blurhash={shown?.blurhash}
            contentPosition={PERSON_CROP}
            {...(drawing && dressingTitle ? { blurRadius: 5 } : finding ? { blurRadius: 2 } : {})}
          />
        ) : own ? (
          // Her photograph is on its way and her phone no longer holds it: its loading state.
          <Skeleton width="100%" aspectRatio={4 / 5} />
        ) : stand ? (
          <Image
            source={stand}
            alt={lookbook.figure.alt}
            contentPosition={PERSON_CROP}
            {...(drawing && dressingTitle ? { blurRadius: 5 } : {})}
          />
        ) : modelPending ? (
          <Skeleton width="100%" aspectRatio={4 / 5} />
        ) : (
          <View className="aspect-[4/5] w-full items-center justify-center bg-surface">
            <Icon name="user" size={160} color={control} />
          </View>
        )}
      </View>
      {drawing && dressingTitle ? (
        <DressingVeil title={dressingTitle} line={piecesLine ?? ''} />
      ) : finding ? (
        <DressingVeil title={d.findingPieces} line="" />
      ) : drawing ? (
        <Scanning line={line || d.dressing} corner />
      ) : null}
      {pill && !drawing && !finding ? (
        <ModelPill kind={pill.kind} onPress={pill.onPress} raised={!!pill.raised} />
      ) : null}
      {chip ? (
        <View
          pointerEvents="none"
          className="absolute inset-x-0 items-center"
          style={{ top: '44%' }}
        >
          <View accessibilityLiveRegion="polite" className="rounded-pill bg-bg px-4 py-2">
            <Text size="caption" className="uppercase tracking-widest">
              {chip}
            </Text>
          </View>
        </View>
      ) : null}
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={lookbook.savedLook.back}
          onPress={onBack}
          hitSlop={10}
          testID="saved-look-back"
          className="absolute items-center justify-center rounded-pill"
          style={{ top: top - 2, left: 12, width: 36, height: 36 }}
        >
          <Glass tone="veil-soft" className="absolute inset-0 rounded-pill" />
          <Icon name="back" size={20} color={ink} />
        </Pressable>
      ) : null}
      {failed ? (
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          className="absolute right-3 min-h-11 justify-center rounded-pill border border-hairline bg-bg px-3"
          style={{ top }}
        >
          <Text size="caption" accessibilityLiveRegion="polite">
            {lookbook.figure.undressed(pronoun)}
          </Text>
        </Pressable>
      ) : null}
      {signed ? <SignedPill label={signed} /> : null}
      {onImages ? <ImageStack look={look} onOpen={onImages} /> : null}
    </View>
  );
}

// "Dressing your model" over the photo draft's image while it is drawn (design 04): the picture
// blurred under a cream veil, the sparkle disc, the title in serif italic, the pieces it is
// wearing and a progress line. Web twin: DressingVeil in draft-look.tsx.
function DressingVeil({ title, line }: { title: string; line: string }) {
  const rose = useColor('accent-inspire');
  return (
    <View pointerEvents="none" className="absolute inset-0">
      <View className="absolute inset-0 bg-bg" style={{ opacity: 0.62 }} />
      <View
        accessibilityLiveRegion="polite"
        className="flex-1 items-center justify-center gap-2.5 px-12"
      >
        <View
          className="items-center justify-center rounded-pill bg-surface-raised"
          style={{ width: 44, height: 44 }}
        >
          <Icon name="looks" size={19} color={rose} />
        </View>
        <Text style={{ fontFamily: fonts.displayRegularItalic, fontSize: 22, lineHeight: 25 }}>
          {title}
        </Text>
        {line ? (
          <Text size="caption" tone="muted" numberOfLines={2} className="text-center">
            {line}
          </Text>
        ) : null}
        <ProgressLine />
      </View>
    </View>
  );
}

// An indeterminate progress line, 120pt: a short ink bar sliding along a faint track. Still under
// reduced motion.
function ProgressLine() {
  const reduced = useReducedMotion();
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.timing(x, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, x]);
  return (
    <View
      className="mt-1.5 overflow-hidden rounded-pill bg-hairline"
      style={{ width: 120, height: 2 }}
    >
      <Animated.View
        className="rounded-pill bg-ink"
        style={{
          width: 55,
          height: 2,
          transform: [
            { translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-55, 120] }) },
          ],
        }}
      />
    </View>
  );
}

// The photo draft's pill, centred at the image's foot (Edit look redesign 1 Dec; Annie's redline,
// 1 Dec): words alone, small caps on glass, no icon. Dress your model before the first picture,
// Update model after a change. Web twin: the pill in draft-look.tsx's DraftPhoto.
function ModelPill({
  kind,
  onPress,
  raised = false,
}: {
  kind: 'dress' | 'update';
  onPress: () => void;
  raised?: boolean;
}) {
  const label = kind === 'dress' ? d.pillDress : d.pillUpdate;
  return (
    <View
      className="absolute inset-x-0 items-center"
      style={{ bottom: raised ? 60 : 16 }}
      pointerEvents="box-none"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        testID={`model-pill-${kind}`}
        className="min-h-11 items-center justify-center overflow-hidden rounded-pill px-6"
      >
        <Glass tone="veil-soft" className="absolute inset-0 rounded-pill" />
        <Text
          size="caption"
          className="uppercase"
          style={{ fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2.4 }}
        >
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

// "Suggested by Robes" on a suggestion's photograph, bottom left (design "Suggested looks" 03).
function SignedPill({ label }: { label: string }) {
  const rose = useColor('accent-warm');
  return (
    <View
      className="absolute flex-row items-center gap-1.5 rounded-pill bg-bg"
      style={{ left: 12, bottom: 16, paddingVertical: 7, paddingLeft: 9, paddingRight: 11 }}
      testID="suggested-pill"
    >
      <Icon name="looks" size={12} color={rose} />
      <Text
        size="caption"
        className="uppercase text-accent-warm"
        style={{ fontSize: 9, letterSpacing: 1.4, fontFamily: fonts.sansMedium }}
      >
        {label}
      </Text>
    </View>
  );
}
