'use client';

import { queryKeys, useApi, useApiAll, useApiMutation } from '@robes/api-client/react';
import type { Piece, UpdatePieceInput } from '@robes/contracts';
import { lookbook, wardrobe } from '@robes/copy';
import { dayMonth, longDate } from '@robes/core/calendar';
import { TURN_SPIN_MS, turnScale } from '@robes/core/wardrobe';
import { Icon, type IconName } from '@robes/icons/web';
import { Button, ErrorText, Sheet, Skeleton, Tabs, Text, useToast } from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { useAiConsentGate } from '@/components/consent/ai-consent';
import { SavedTile } from '@/components/looks/look-tiles';
import { SuggestedRail } from '@/components/looks/suggested-rail';
import { DeletePieceDialog } from '@/components/wardrobe/delete-piece-dialog';
import { lengthRenameToast } from '@/components/wardrobe/length-rename';
import { StarButton } from '@/components/wardrobe/piece-card';
import { type PieceField, PieceFieldSheet } from '@/components/wardrobe/piece-field-sheet';
import { PieceFooter, pieceFooterRoom } from '@/components/wardrobe/piece-footer';
import { PieceHeader } from '@/components/wardrobe/piece-header';
import { PieceImage } from '@/components/wardrobe/piece-image';
import { PieceRow, RecordRows, type RecordTab } from '@/components/wardrobe/piece-rows';
import { PieceStyle, useStyleBox } from '@/components/wardrobe/piece-style';
import { usePiecePhoto } from '@/components/wardrobe/use-piece-photo';
import { useRemovePiece } from '@/components/wardrobe/use-remove-piece';
import { useStarPiece } from '@/components/wardrobe/use-star-piece';
import { errorCopy } from '@/lib/error-copy';
import { useReread } from '@/lib/reread';
import { PHOTO_ACCEPT } from '@/lib/upload';
import { invalidateWardrobe, pieceIsReading } from '@/lib/wardrobe';

const copy = wardrobe.piece;
const READING_REFRESH_MS = 2000;
// A page of a piece's looks; every page is read, so "In N looks" counts them all.
const LOOKS_LIMIT = 60;
// The photograph's sizes on this page, shared with rotate's preload so the one loaded is the
// one shown.
const PHOTO_SIZES = '(min-width: 1024px) 560px, (min-width: 768px) 576px, 100vw';
const TABS = [copy.tabs.piece, copy.tabs.colour, copy.tabs.wearing] as const;
type TabLabel = (typeof TABS)[number];
const TAB_OF: Record<TabLabel, RecordTab> = {
  [copy.tabs.piece]: 'piece',
  [copy.tabs.colour]: 'colour',
  [copy.tabs.wearing]: 'wearing',
};

// The record (legacy Piece_Sheet 01; Front Door PRD rev 3 §7.3): the photograph, her name for it
// with the pencil on it, then PIECE · COLOUR · WEARING over the record's rows. Every fact is a row
// that opens its own drawer — there is no form, so what the title says and what a row says can
// never disagree. The favourite star is in the bar; Delete piece is a quiet outline pill at the end
// of the page, asked first (plan R14); and the sticky footer is the page's one ink button, Style
// this piece (OwnedPiece artboard, 2 Dec). Native twin:
// mobile/src/features/wardrobe/PieceDetail.tsx.
export function PieceDetail({ id }: { id: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const reread = useReread();
  const star = useStarPiece();
  const [field, setField] = useState<PieceField | null>(null);
  const [tab, setTab] = useState<TabLabel>(TABS[0]);
  const [open, setOpen] = useState<'wears' | 'looks' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const style = useStyleBox();
  const photo = usePiecePhoto(id, PHOTO_SIZES);
  const query = useApi(
    'wardrobe.get',
    { params: { id } },
    {
      // Reading, or the photo she just replaced still rendering (its local copy stands in
      // meanwhile): refresh until it fills in, so Rotate appears once there is a photo to turn.
      // Native twin: the same refetchInterval in mobile/src/features/wardrobe/PieceDetail.tsx.
      refetchInterval: (q) =>
        pieceIsReading(q.state.data) || q.state.data?.image?.status === 'pending'
          ? READING_REFRESH_MS
          : false,
    },
  );
  const piece = query.data;

  const toast = useToast();
  const update = useApiMutation('wardrobe.update', {
    onSuccess: (data, args) => {
      queryClient.setQueryData(queryKeys.call('wardrobe.get', { params: { id } }), data);
      void invalidateWardrobe(queryClient);
      // A length her name contradicts offers the name renamed; only her tap renames it. Native
      // twin: the update's onSuccess in mobile/src/features/wardrobe/PieceDetail.tsx.
      const offer = lengthRenameToast(data, args.input, (label) => {
        update.mutateAsync({ params: { id }, input: { label } }).then(
          () => toast({ message: wardrobe.length.renamed }),
          // The page's own error line says what went wrong.
          () => {},
        );
      });
      if (offer) toast(offer);
    },
  });
  const remove = useRemovePiece();

  if (query.isError) return <ErrorText>{errorCopy(query.error)}</ErrorText>;
  if (!piece) {
    return (
      <div aria-busy className="mx-auto flex w-full max-w-xl flex-col gap-6">
        <Skeleton className="aspect-[4/5]" />
        <Skeleton shape="text" className="h-10 w-2/3" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    );
  }

  const save = (input: UpdatePieceInput) => update.mutate({ params: { id }, input });
  const ready = piece.status === 'ready';

  return (
    <div
      className={`mx-auto flex w-full max-w-xl flex-col lg:max-w-none ${ready ? pieceFooterRoom : ''}`}
    >
      {/* The canvas's bar (3b): ‹, the name in the serif, the favourite star at the right. Her
          name for it is edited from the PIECE tab's Name row (✎). */}
      <PieceHeader
        title={ready ? piece.label : piece.status === 'reading' ? wardrobe.newPiece : piece.label}
        back="/wardrobe"
        faint={!ready}
        trailing={
          <StarButton
            label={piece.label}
            on={piece.heroPosition !== null}
            onToggle={() => star.toggle(piece)}
          />
        }
      />
      {/* Beta's two columns (Robes_Piece_IA): the piece at 38% from 1024px, the record beside it;
        one column, photograph first, below. */}
      <article className="grid w-full grid-cols-1 gap-8 lg:grid-cols-[clamp(360px,38%,560px)_minmax(0,1fr)] lg:items-start lg:gap-14">
        <div className="flex min-w-0 flex-col gap-6">
          {/* The whole cut-out, edge to edge on a phone (canvas 3b), contained on white. */}
          <div className="relative -mx-5 overflow-hidden bg-surface-raised md:mx-0 md:rounded-soft md:border md:border-hairline">
            <Turned turn={photo.turnFor(piece.image?.assetId)} image={piece.image}>
              <PieceImage piece={piece} contain sizes={PHOTO_SIZES} priority />
            </Turned>
            <PhotoDiscs
              photo={photo}
              hasPhoto={piece.image !== null}
              canRotate={canRotate(piece.image)}
            />
          </div>
          {piece.status === 'reading' ? (
            <Text role="status" tone="muted">
              {wardrobe.reading}
            </Text>
          ) : null}
          {piece.status === 'failed' ? (
            // Audit F3: never a dead end; Try again reads the photo anew, and the Name row (PIECE)
            // names it by hand.
            <div className="flex flex-col items-start gap-2">
              <ErrorText>{wardrobe.noPieceFound}</ErrorText>
              <Button
                variant="outline"
                loading={reread.isPending}
                onClick={() => reread.mutate({ params: { id: piece.id }, input: {} })}
                data-testid="piece-read-again"
              >
                {wardrobe.readAgain}
              </Button>
            </div>
          ) : null}

          {/* PIECE · COLOUR · WEARING (PRD §7.3): one tab's rows at a time. */}
          <Tabs items={TABS} value={tab} onChange={setTab} label={copy.sections.piece} />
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
          {update.isError ? <ErrorText>{errorCopy(update.error)}</ErrorText> : null}
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          <SuggestedRail pieceId={id} />

          {/* Delete piece (§7.3, R14), the last thing on the page and never in its footer: a quiet
              outline pill, asked first; the Undo toast still follows. */}
          <Button
            variant="outline"
            block
            className="min-h-11"
            onClick={() => setConfirm(true)}
            data-testid="delete-piece"
          >
            {copy.delete}
          </Button>
        </div>

        <DeletePieceDialog
          open={confirm}
          onDelete={() => {
            setConfirm(false);
            remove.mutate({ params: { id } });
            router.push('/wardrobe');
          }}
          onCancel={() => setConfirm(false)}
        />
        <Sheet
          open={open === 'wears'}
          onOpenChange={(next) => {
            if (!next) setOpen(null);
          }}
          title={copy.rows.worn}
        >
          <Wears pieceId={id} />
        </Sheet>
        <Sheet
          open={open === 'looks'}
          onOpenChange={(next) => {
            if (!next) setOpen(null);
          }}
          title={copy.rows.inLooks}
        >
          <InLooks pieceId={id} />
        </Sheet>

        <PieceFieldSheet
          piece={piece}
          field={field}
          onClose={() => setField(null)}
          onSave={save}
          saving={update.isPending}
        />
        {/* Style a piece (handoff 24 Nov): once Robes has read it, and never over another sheet. */}
        {ready ? <PieceStyle piece={piece} open={style.open} onClose={style.close} /> : null}
      </article>
      {/* The style box stands where the footer does, so the footer steps aside for it. */}
      {ready && !style.open ? (
        <PieceFooter>
          <Button variant="primary" block onClick={style.show} data-testid="piece-style">
            <Icon name="looks" size={16} />
            {copy.stylePiece}
          </Button>
        </PieceFooter>
      ) : null}
    </div>
  );
}

// Her own photograph can turn: one ready with renditions. A Shop picture has none, and nothing
// of hers to turn. Native twin: canRotate in mobile/src/features/wardrobe/PieceDetail.tsx.
function canRotate(image: Piece['image']): boolean {
  return image?.status === 'ready' && image.renditions.length > 0;
}

// The discs at the photograph's bottom-right (design "Manual rotate", Dec 2026): Rotate, which
// turns a sideways photo a quarter clockwise, then Replace photo — or the camera when there is no
// photo yet. Both are the twin's redraw disc (model-view.tsx; Annie, 19 Nov). The web's replace is
// her file picker, as in Add pieces; native opens the piece camera. Native twin: PhotoDiscs in
// mobile/src/features/wardrobe/PieceDetail.tsx.
function PhotoDiscs({
  photo,
  hasPhoto,
  canRotate,
}: {
  photo: ReturnType<typeof usePiecePhoto>;
  hasPhoto: boolean;
  canRotate: boolean;
}) {
  const file = useRef<HTMLInputElement>(null);
  // Her yes to Gemini comes before the file picker opens on her first photo (App Store 5.1.2(i)).
  const consent = useAiConsentGate();
  const label = hasPhoto ? copy.changePhoto : copy.addPhoto;
  return (
    <>
      <div className="absolute right-3.5 bottom-3.5 z-10 flex gap-3">
        {/* Rotate answers every tap, even while a turn is on its way (turnNext). */}
        {canRotate ? (
          <PhotoDisc
            label={copy.rotatePhoto}
            icon="rotate"
            busy={photo.busy}
            onClick={photo.rotate}
            testId="piece-rotate"
          />
        ) : null}
        <PhotoDisc
          label={label}
          icon={hasPhoto ? 'replacePhoto' : 'camera'}
          busy={photo.busy || photo.turning}
          onClick={() => consent.gate(() => file.current?.click())}
          testId="piece-photo"
        />
      </div>
      <input
        ref={file}
        type="file"
        accept={PHOTO_ACCEPT}
        // The disc is the door; the input itself is hidden from assistive tech.
        aria-hidden
        aria-label={label}
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          void photo.change(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {consent.ask}
    </>
  );
}

// The photograph as rotate has it: spun at her tap, sized to stand whole in its frame while it
// lies a quarter over (`turnScale`, the size the turned photograph will have), and back at rest
// without a move once the turned photograph stands in. Still under reduced motion. Native twin:
// Turned in mobile/src/features/wardrobe/PieceDetail.tsx.
function Turned({
  turn,
  image,
  children,
}: {
  turn: { degrees: number; animate: boolean };
  image: Piece['image'];
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { degrees } = turn;
  const [scale, setScale] = useState(1);
  // Measured before paint, so the spin starts at its final size.
  useLayoutEffect(() => {
    const frame = box.current;
    const img = frame?.querySelector<HTMLImageElement>('img:not([aria-hidden])');
    const natural =
      img && img.naturalWidth > 0 ? { width: img.naturalWidth, height: img.naturalHeight } : null;
    const size = frame ? { width: frame.clientWidth, height: frame.clientHeight } : null;
    setScale(size ? turnScale(degrees, size, natural ?? fallbackSize(image)) : 1);
  }, [degrees, image]);
  return (
    <div
      ref={box}
      data-turn={degrees % 360}
      // Only a spin moves: the turned photograph standing in must not ease back (the duration
      // alone would animate every property).
      className={turn.animate ? 'motion-safe:transition-transform motion-safe:ease-out' : ''}
      style={{
        ...(turn.animate ? { transitionDuration: `${TURN_SPIN_MS}ms` } : {}),
        ...(degrees ? { transform: `rotate(${degrees}deg) scale(${scale})` } : {}),
      }}
    >
      {children}
    </div>
  );
}

// The stored photograph's size where the shown one is not known yet; a cutout's own is its own.
function fallbackSize(image: Piece['image']): { width: number; height: number } | null {
  return image && !image.cutout && image.width && image.height
    ? { width: image.width, height: image.height }
    : null;
}

function PhotoDisc({
  label,
  icon,
  busy,
  onClick,
  testId,
}: {
  label: string;
  icon: IconName;
  busy: boolean;
  onClick: () => void;
  testId: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-busy={busy}
      aria-label={label}
      title={label}
      data-testid={testId}
      className="flex size-11 items-center justify-center rounded-pill bg-veil text-ink shadow-float backdrop-blur-[22px] focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:opacity-50"
    >
      <Icon name={icon} size={18} />
    </button>
  );
}

// The WEARING tab's first rows (PRD §7.3): Worn ("8 times · last 27 Oct") and In looks, each
// opening its list in a sheet. Native twin: WearingRows in PieceDetail.tsx.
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
    : wardrobe.card.new;
  return (
    <>
      <PieceRow
        label={copy.rows.worn}
        value={worn}
        {...(piece.wearCount ? { onClick: onWorn } : {})}
      />
      <PieceRow
        label={copy.rows.inLooks}
        value={looks.data ? String(looks.data.items.length) : '—'}
        onClick={onLooks}
      />
    </>
  );
}

// "In N looks": the saved looks she has put this piece on, drawn as the Lookbook draws them.
function InLooks({ pieceId }: { pieceId: string }) {
  const query = useApiAll('looks.list', { input: { limit: LOOKS_LIMIT, pieceId } });
  const items = query.data?.items ?? [];
  if (query.isPending) return <Skeleton shape="text" className="h-4 w-40" />;
  return (
    <section aria-label={copy.rows.inLooks} className="flex flex-col gap-2 pb-4">
      {items.length ? (
        <ul className="grid grid-cols-2 gap-3">
          {items.map((look) => (
            <li key={look.id}>
              <SavedTile look={look} />
            </li>
          ))}
        </ul>
      ) : (
        <Text size="small" tone="muted" italic>
          {copy.sections.noLooksHint}
        </Text>
      )}
    </section>
  );
}

// The piece's own record: the days it was on her, and the look she wore it in.
function Wears({ pieceId }: { pieceId: string }) {
  const query = useApi('wardrobe.wears', { params: { id: pieceId } });
  const items = query.data?.items ?? [];
  const undated = query.data?.undated ?? 0;
  if (query.isPending) return <Skeleton shape="text" className="h-4 w-40" />;
  if (items.length === 0 && !undated) {
    return (
      <Text size="small" tone="muted" italic className="pb-4">
        {copy.wears.none}
      </Text>
    );
  }
  return (
    <section aria-label={copy.rows.worn} className="flex flex-col gap-2 pb-4">
      {items.length ? (
        <ul className="flex flex-col divide-y divide-hairline overflow-hidden rounded-crisp border border-hairline bg-surface">
          {items.map((wear) => (
            <li key={wear.id}>
              <Link
                href={`/plan/${wear.wornOn}`}
                aria-label={copy.wears.openDay(longDate(wear.wornOn))}
                className="flex min-h-12 items-center gap-3 px-4 py-3 hover:bg-bg focus-visible:outline-[1.5px] focus-visible:-outline-offset-2 focus-visible:outline-focus-ring"
              >
                <Text size="small" className="shrink-0">
                  {dayMonth(wear.wornOn)}
                </Text>
                <Text size="caption" tone="faint" italic className="min-w-0 flex-1 truncate">
                  {wear.lookName ?? ''}
                </Text>
                <Icon name="forward" size={15} className="shrink-0 text-ink-faint" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {undated ? (
        <Text size="caption" tone="faint" italic>
          {copy.wears.undated(undated)}
        </Text>
      ) : null}
    </section>
  );
}
