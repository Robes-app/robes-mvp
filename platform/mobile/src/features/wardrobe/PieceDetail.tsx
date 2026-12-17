import { queryKeys, useApi, useApiAll, useApiMutation } from '@robes/api-client/react';
import type { Piece, UpdatePieceInput } from '@robes/contracts';
import { wardrobe as copy, lookbook, ui } from '@robes/copy';
import { dayMonth, longDate } from '@robes/core/calendar';
import { TURN_SPIN_MS, turnScale } from '@robes/core/wardrobe';
import { Icon, type IconName } from '@robes/icons/native';
import { shadowNative } from '@robes/tokens';
import {
  Button,
  EmptyState,
  ErrorText,
  Glass,
  Image,
  MIN_TOUCH,
  Skeleton,
  Tabs,
  Text,
  useColor,
  useReducedMotion,
  useToast,
} from '@robes/ui-native';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, View } from 'react-native';
import { DetentSheet } from '@/components/DetentSheet';
import { CaptureCamera } from '@/features/capture/CaptureCamera';
import { useAiConsentGate } from '@/features/consent/AiConsent';
import { SavedTile } from '@/features/looks/LookTiles';
import { SuggestedRail } from '@/features/looks/SuggestedRail';
import { errorMessage } from '@/lib/errors';
import { cutoutUri, pieceDetailUri } from '@/lib/images';
import { localPreview } from '@/lib/local-previews';
import { DeletePieceDialog } from './DeletePieceDialog';
import { lengthRenameToast } from './length-rename';
import { NoPhoto } from './PieceCard';
import { type PieceField, PieceFieldSheet } from './PieceFieldSheet';
import { BarToggle, PieceHeader } from './PieceHeader';
import { PieceRow, RecordRows, type RecordTab } from './PieceRows';
import { PieceStyle } from './PieceStyle';
import { READING_REFRESH_MS, useDeletePiece, usePiecePhoto, useStarPiece } from './pieces';
import { useReread } from './reread';

// A page of a piece's looks; every page is read, so "In N looks" counts them all.
const LOOKS_LIMIT = 60;
const TABS = [copy.piece.tabs.piece, copy.piece.tabs.colour, copy.piece.tabs.wearing] as const;
type TabLabel = (typeof TABS)[number];
const TAB_OF: Record<TabLabel, RecordTab> = {
  [copy.piece.tabs.piece]: 'piece',
  [copy.piece.tabs.colour]: 'colour',
  [copy.piece.tabs.wearing]: 'wearing',
};

// The record (legacy Piece_Sheet 01; Front Door canvas 3b, PRD rev 3 §7.3): the bar with her name
// for it and the Hero Rack star, the photograph edge to edge, then PIECE · COLOUR · WEARING over the
// record's rows. Every fact is a row
// that opens its own drawer — there is no form, so what the title says and what a row says can
// never disagree. Delete piece ends the page and closes it, asked first (plan R14); the sticky
// footer is the page's one ink button, Style this piece (piece pages design, 2 Dec). Web twin:
// app/src/app/(app)/piece/[id]/piece-detail.tsx.
export function PieceDetail({ id }: { id: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [field, setField] = useState<PieceField | null>(null);
  const [tab, setTab] = useState<TabLabel>(TABS[0]);
  const [open, setOpen] = useState<'wears' | 'looks' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const photo = usePiecePhoto(id);
  // The shown picture's own size, for rotate's fit while it lies a quarter over.
  const [shownSize, setShownSize] = useState<{ width: number; height: number } | null>(null);
  const {
    data: piece,
    isPending,
    isError,
    error,
    refetch,
  } = useApi(
    'wardrobe.get',
    { params: { id } },
    {
      // Reading, or a photo still rendering, whichever visit changed it: refresh until it fills in.
      refetchInterval: (q) =>
        q.state.data?.status === 'reading' || q.state.data?.image?.status === 'pending'
          ? READING_REFRESH_MS
          : false,
    },
  );
  const [camera, setCamera] = useState(false);
  // The piece camera waits for her yes to Google Gemini.
  const consent = useAiConsentGate();
  const [photoFailed, setPhotoFailed] = useState(false);
  const reread = useReread();
  const remove = useDeletePiece();
  const star = useStarPiece();
  const toast = useToast();
  const update = useApiMutation('wardrobe.update', {
    onSuccess: async (saved, args) => {
      queryClient.setQueryData(queryKeys.call('wardrobe.get', { params: { id: saved.id } }), saved);
      // A length her name contradicts offers the name renamed; only her tap renames it. Web twin:
      // the update's onSuccess in app/src/app/(app)/piece/[id]/piece-detail.tsx.
      const offer = lengthRenameToast(saved, args.input, (label) => {
        update.mutateAsync({ params: { id: saved.id }, input: { label } }).then(
          () => toast.show({ message: copy.length.renamed }),
          // The page's own error line says what went wrong.
          () => {},
        );
      });
      if (offer) toast.show(offer);
      await queryClient.invalidateQueries({ queryKey: queryKeys.route('wardrobe.list') });
    },
  });

  if (isPending) {
    return (
      <View className="gap-4 px-6">
        <Skeleton width="100%" aspectRatio={4 / 5} />
        <Skeleton shape="text" width="60%" height={28} />
      </View>
    );
  }
  if (isError || !piece) {
    // Audit F5: an error is never a dead end.
    return (
      <EmptyState
        title={errorMessage(error)}
        action={{ label: ui.retry, onPress: () => void refetch() }}
      />
    );
  }

  // The piece cut out of her photograph, where one was made; else the photograph (PieceCard Photo).
  const cutout = cutoutUri(piece.image);
  const uri = pieceDetailUri(piece.image);
  // The photo she just picked stands in until its renditions land.
  const shown = uri ?? localPreview(piece.image?.assetId);
  const reading = piece.status === 'reading';
  const ready = piece.status === 'ready';
  const save = (input: UpdatePieceInput) => update.mutate({ params: { id: piece.id }, input });
  return (
    <View className="flex-1">
      {/* The canvas's bar (3b): ‹, the name in the serif, the Hero Rack star at the right. Her
          name for it is edited from the PIECE tab's Name row (✎). */}
      <PieceHeader
        title={ready ? piece.label : reading ? copy.newPiece : piece.label}
        faint={!ready}
        trailing={
          <BarToggle
            icon="star"
            on={piece.heroPosition !== null}
            label={
              piece.heroPosition !== null
                ? copy.card.unstar(piece.label)
                : copy.card.star(piece.label)
            }
            onPress={() => star(piece)}
          />
        }
      />
      <ScrollView contentContainerClassName="gap-5 pb-10">
        {/* The whole cut-out, edge to edge on white in a 4:5 frame: never cropped at the hem. The
            frame stands without a photo too, so Replace photo has a place to sit. */}
        <View className="relative bg-surface-raised">
          {shown ? (
            <Turned turn={photo.turnFor(piece.image?.assetId)} size={shownSize}>
              <Image
                source={shown}
                alt={copy.photoAlt(piece.label)}
                blurhash={uri && !cutout ? piece.image?.blurhash : null}
                contentFit="contain"
                // The turned photograph is loaded before it stands in: it swaps without a fade.
                transition={photo.turning ? 0 : 200}
                onLoadSize={setShownSize}
              />
            </Turned>
          ) : piece.image?.status === 'pending' ? (
            <Skeleton width="100%" aspectRatio={4 / 5} />
          ) : (
            <NoPhoto size={56} />
          )}
          <PhotoDiscs
            hasPhoto={piece.image !== null}
            canRotate={canRotate(piece.image)}
            busy={photo.busy}
            onRotate={photo.rotate}
            onReplace={() => consent.gate(() => setCamera(true))}
          />
        </View>
        <View className="gap-5 px-5">
          {reading ? <Text tone="muted">{copy.reading}</Text> : null}
          {piece.status === 'failed' ? (
            // Audit F3: never a dead end; Try again reads the photo anew, and the Name row (PIECE)
            // names it by hand.
            <View className="items-start gap-2">
              <ErrorText>{copy.noPieceFound}</ErrorText>
              <Button
                variant="outline"
                loading={reread.isPending}
                onPress={() => reread.mutate({ params: { id: piece.id }, input: {} })}
                testID="piece-read-again"
              >
                {copy.readAgain}
              </Button>
              {reread.isError ? <ErrorText>{errorMessage(reread.error)}</ErrorText> : null}
            </View>
          ) : null}

          {/* PIECE · COLOUR · WEARING (PRD §7.3): one tab's rows at a time. */}
          <Tabs items={TABS} value={tab} onChange={setTab} testID="piece-tabs" />
          <RecordRows
            values={piece}
            onField={setField}
            only={TAB_OF[tab]}
            wearing={
              <WearingRows
                piece={piece}
                onWorn={() => setOpen('wears')}
                onLooks={() => setOpen('looks')}
              />
            }
          />
          <SuggestedRail pieceId={piece.id} />
          {update.isError ? <ErrorText>{errorMessage(update.error)}</ErrorText> : null}

          {/* Delete piece (§7.3, R14; piece pages design, 2 Dec): a quiet outline at the end of the
              page, never in the footer; asked first, and the Undo toast still follows. */}
          <Button
            variant="outline"
            onPress={() => setConfirm(true)}
            testID="delete-piece"
            accessibilityHint={copy.piece.deleteBody}
          >
            {copy.piece.delete}
          </Button>
        </View>
      </ScrollView>
      <DeletePieceDialog
        open={confirm}
        onDelete={() => {
          setConfirm(false);
          remove.mutate({ params: { id: piece.id } });
          router.back();
        }}
        onCancel={() => setConfirm(false)}
      />
      {/* Her wears and the looks she wears it in run long: iOS's own sheet, pulled up to full. */}
      <DetentSheet
        open={open === 'wears'}
        onClose={() => setOpen(null)}
        title={copy.piece.rows.worn}
        scroll
        testID="piece-wears"
      >
        <Wears pieceId={piece.id} />
      </DetentSheet>
      <DetentSheet
        open={open === 'looks'}
        onClose={() => setOpen(null)}
        title={copy.piece.rows.inLooks}
        scroll
        testID="piece-looks"
      >
        <InLooks pieceId={piece.id} onOpen={() => setOpen(null)} />
      </DetentSheet>
      <PieceFieldSheet
        piece={piece}
        field={field}
        onClose={() => setField(null)}
        onSave={save}
        saving={update.isPending}
      />
      {/* The piece camera (Annie, 19 Nov): the Add pieces camera, one photograph, her photos
          bottom-left; Use photo puts it on the piece. */}
      <Modal
        visible={camera}
        animationType="fade"
        presentationStyle="fullScreen"
        onRequestClose={() => setCamera(false)}
      >
        {camera ? (
          <CaptureCamera
            copy={copy.piece.camera}
            review="pills"
            busy={photo.busy}
            error={photoFailed ? copy.piece.camera.failed : null}
            onUse={(picked) =>
              void photo.use(picked).then((ok) => {
                setPhotoFailed(!ok);
                if (ok) setCamera(false);
              })
            }
            onClose={() => {
              setPhotoFailed(false);
              setCamera(false);
            }}
          />
        ) : null}
      </Modal>
      {consent.ask}
      {/* Style a piece (handoff 24 Nov): the footer's button, once Robes has read it; its box never
          opens over another sheet. */}
      {ready ? (
        <PieceStyle
          piece={piece}
          hidden={field !== null || open !== null || confirm || camera || consent.asking}
        />
      ) : null}
    </View>
  );
}

// Her own photograph can turn: one ready with renditions. A Shop picture has none, and nothing
// of hers to turn. Web twin: canRotate in app/src/app/(app)/piece/[id]/piece-detail.tsx.
function canRotate(image: Piece['image']): boolean {
  return image?.status === 'ready' && image.renditions.length > 0;
}

// The discs at the photograph's bottom-right (design "Manual rotate", Dec 2026): Rotate, which
// turns a sideways photo a quarter clockwise, then Replace photo — or the camera when there is no
// photo yet, which opens the piece camera. Web twin: PhotoDiscs in
// app/src/app/(app)/piece/[id]/piece-detail.tsx.
function PhotoDiscs({
  hasPhoto,
  canRotate,
  busy,
  onRotate,
  onReplace,
}: {
  hasPhoto: boolean;
  canRotate: boolean;
  busy: boolean;
  onRotate: () => void;
  onReplace: () => void;
}) {
  return (
    <View className="absolute flex-row gap-3" style={{ right: 14, bottom: 14 }}>
      {/* Rotate answers every tap, even while a turn is on its way (turnNext). */}
      {canRotate ? (
        <PhotoDisc
          label={copy.piece.rotatePhoto}
          icon="rotate"
          busy={busy}
          onPress={onRotate}
          testID="piece-rotate"
        />
      ) : null}
      <PhotoDisc
        label={hasPhoto ? copy.piece.changePhoto : copy.piece.addPhoto}
        icon={hasPhoto ? 'replacePhoto' : 'camera'}
        busy={busy}
        onPress={onReplace}
        testID="piece-photo"
      />
    </View>
  );
}

// The photograph as rotate has it: spun at her tap, sized to stand whole in its frame while it
// lies a quarter over (`turnScale`, the size the turned photograph will have), and back at rest
// without a move once the turned photograph stands in. Still under reduced motion. Web twin:
// Turned in app/src/app/(app)/piece/[id]/piece-detail.tsx.
function Turned({
  turn,
  size,
  children,
}: {
  turn: { degrees: number; animate: boolean };
  size: { width: number; height: number } | null;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const { degrees } = turn;
  const scale = turnScale(degrees, frame, size);
  const angle = useRef(new Animated.Value(degrees)).current;
  const sized = useRef(new Animated.Value(scale)).current;
  useEffect(() => {
    if (!turn.animate || reduced) {
      angle.setValue(degrees);
      sized.setValue(scale);
      return;
    }
    const spin = Animated.parallel([
      Animated.timing(angle, {
        toValue: degrees,
        duration: TURN_SPIN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(sized, {
        toValue: scale,
        duration: TURN_SPIN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    spin.start();
    return () => spin.stop();
  }, [degrees, scale, turn.animate, reduced, angle, sized]);
  return (
    <Animated.View
      testID="piece-turn"
      onLayout={(e) =>
        setFrame({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })
      }
      style={{
        transform: [
          {
            rotate: angle.interpolate({
              inputRange: [0, 360],
              outputRange: ['0deg', '360deg'],
              extrapolate: 'extend',
            }),
          },
          { scale: sized },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

function PhotoDisc({
  label,
  icon,
  busy,
  onPress,
  testID,
}: {
  label: string;
  icon: IconName;
  busy: boolean;
  onPress: () => void;
  testID: string;
}) {
  const ink = useColor('ink');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      className={`items-center justify-center rounded-pill ${busy ? 'opacity-50' : ''}`}
      style={[{ width: MIN_TOUCH, height: MIN_TOUCH }, shadowNative.float]}
      testID={testID}
    >
      <Glass tone="veil" className="absolute inset-0 rounded-pill" />
      <Icon name={icon} size={18} color={ink} />
    </Pressable>
  );
}

// The WEARING tab's first rows (PRD §7.3): Worn ("8 times · last 27 Oct") and In looks, each
// opening its list in a sheet. Web twin: WearingRows in piece-detail.tsx.
function WearingRows({
  piece,
  onWorn,
  onLooks,
}: {
  piece: { id: string; wearCount: number };
  onWorn: () => void;
  onLooks: () => void;
}) {
  const wears = useApi('wardrobe.wears', { params: { id: piece.id } });
  const looks = useApiAll('looks.list', { input: { limit: LOOKS_LIMIT, pieceId: piece.id } });
  const last = wears.data?.items[0]?.wornOn;
  // Never worn reads "New" and opens nothing (canvas 3b); worn, the count and the last day.
  const worn = piece.wearCount
    ? lookbook.savedLook.details.wornSummary(piece.wearCount, last ? dayMonth(last) : null)
    : copy.card.new;
  return (
    <>
      <PieceRow
        first
        label={copy.piece.rows.worn}
        value={worn}
        {...(piece.wearCount ? { onPress: onWorn } : {})}
      />
      <PieceRow
        label={copy.piece.rows.inLooks}
        value={looks.data ? String(looks.data.items.length) : '—'}
        onPress={onLooks}
      />
    </>
  );
}

// The piece's own record: the days it was on her, and the look she wore it in.
function Wears({ pieceId }: { pieceId: string }) {
  const router = useRouter();
  const faint = useColor('ink-faint');
  const query = useApi('wardrobe.wears', { params: { id: pieceId } });
  const items = query.data?.items ?? [];
  const undated = query.data?.undated ?? 0;
  if (query.isPending) return <Skeleton shape="text" width="60%" />;
  if (items.length === 0 && !undated) {
    return (
      <Text size="small" tone="muted" italic>
        {copy.piece.wears.none}
      </Text>
    );
  }
  return (
    <View className="gap-2 pb-6">
      {items.length ? (
        <View className="overflow-hidden rounded-crisp border border-hairline bg-surface">
          {items.map((wear, i) => (
            <Pressable
              key={wear.id}
              accessibilityRole="link"
              accessibilityLabel={copy.piece.wears.openDay(longDate(wear.wornOn))}
              onPress={() => router.push(`/day/${wear.wornOn}`)}
              className={`flex-row items-center gap-3 px-4 py-3 ${i ? 'border-hairline border-t' : ''}`}
            >
              <Text size="small">{dayMonth(wear.wornOn)}</Text>
              <Text size="caption" tone="faint" italic numberOfLines={1} className="flex-1">
                {wear.lookName ?? ''}
              </Text>
              <Icon name="forward" size={15} color={faint} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {undated ? (
        <Text size="caption" tone="faint" italic>
          {copy.piece.wears.undated(undated)}
        </Text>
      ) : null}
    </View>
  );
}

// "In N looks": the saved looks she has put this piece on, drawn as the Lookbook draws them.
function InLooks({ pieceId, onOpen }: { pieceId: string; onOpen: () => void }) {
  const router = useRouter();
  const query = useApiAll('looks.list', { input: { limit: LOOKS_LIMIT, pieceId } });
  const items = query.data?.items ?? [];
  if (query.isPending) return <Skeleton shape="text" width="60%" />;
  return (
    <View className="gap-2 pb-6">
      {items.length ? (
        <View className="flex-row flex-wrap gap-3">
          {items.map((look) => (
            <View key={look.id} style={{ width: '47%' }}>
              <SavedTile
                look={look}
                onPress={() => {
                  onOpen();
                  router.push(`/look/${look.id}`);
                }}
              />
            </View>
          ))}
        </View>
      ) : (
        <Text size="small" tone="muted" italic>
          {copy.piece.sections.noLooksHint}
        </Text>
      )}
    </View>
  );
}
