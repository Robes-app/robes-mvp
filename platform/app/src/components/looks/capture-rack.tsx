'use client';

import type { Look } from '@robes/contracts';
import { lookbook } from '@robes/copy';
import { sheetL1For } from '@robes/core';
import { foundKeys, type RackRow } from '@robes/core/looks';
import { Icon, type IconName } from '@robes/icons/web';
import { Button, ErrorText, Image, Sheet, Skeleton, Text } from '@robes/ui';
import type { ReactNode } from 'react';
import { CropThumb } from '@/components/photo-pieces/photo-frame';
import { CardRow } from '@/components/wardrobe/piece-card';
import type { CaptureRack } from '@/lib/capture-rack';
import { imageSources, pieceSources } from '@/lib/image';
import { localPreview } from '@/lib/local-previews';

const copy = lookbook.draftLook.capture;
const focus =
  'focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring';
const _quiet = `min-h-11 self-center font-sans text-ink-faint text-xs underline underline-offset-[3px] hover:text-ink ${focus}`;

// Her photograph's address: its renditions, else the file in hand while they are made.
const photoSrc = (look: Look): string | null =>
  look.photo
    ? (imageSources(look.photo.renditions)?.src ?? localPreview(look.photo.assetId) ?? null)
    : null;

const sheetOf = (row: Pick<RackRow, 'category' | 'categoryL2'>) =>
  (row.categoryL2 && sheetL1For(row.categoryL2)) || row.category;

// A found row's action: a 30px white disc on a fine edge in a 40 × 44 target (Edit look redesign,
// Piece row states, 1 Dec), its name on a dark pill above it on hover and focus. `tone` sunk:
// Looks like your…'s tick.
function RowDisc({
  icon,
  label,
  tone = 'raised',
  onClick,
  testId,
}: {
  icon: IconName;
  label: string;
  tone?: 'raised' | 'sunk';
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      data-testid={testId}
      className={`group/disc relative z-10 flex h-11 w-10 items-center justify-center rounded-pill ${focus}`}
    >
      <span
        className={`flex size-[30px] items-center justify-center rounded-pill ${tone === 'sunk' ? 'bg-surface-sunk' : 'border-[0.5px] border-rule-mid bg-surface-raised'} ${icon === 'close' ? 'text-ink-muted' : 'text-ink'}`}
      >
        <Icon name={icon} size={icon === 'close' ? 11 : 15} />
      </span>
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-0.5 hidden -translate-x-1/2 whitespace-nowrap rounded-pill bg-ink px-2.5 py-1.5 font-sans text-[11px] text-bg group-hover/disc:block group-focus-visible/disc:block"
      >
        {label}
      </span>
    </button>
  );
}

// The Rack's heading on a look from her photograph: the serif title, and what Robes is doing.
function Head({ status }: { status?: string }) {
  return (
    <div className="flex h-7 items-center gap-2">
      <h2 className="flex-1 font-display font-normal text-[17px] text-ink-faint tracking-[0.01em]">
        {lookbook.draftLook.rack}
      </h2>
      {status ? (
        <span role="status" className="font-sans text-ink-faint text-xs">
          {status}
        </span>
      ) : null}
    </div>
  );
}

// A piece found in her photograph, not filed yet (Edit look redesign, Piece row states, 1 Dec): a
// dashed card (it needs her action), the crop, category, name, and its brand or "From your photo".
// Its one action, the hanger +, opens the found-piece sheet (03a); there is no chevron until it is
// hers. A × on hover takes it off the look (Undo in the toast). Where Robes spots a likely piece of
// hers, "Looks like your …" sits on a second line with × (not mine) and the tick (link it). Native
// twin: features/looks/CaptureRack.tsx.
export function CaptureRow({
  row,
  look,
  capture,
  onFile,
  onRemove,
  adding,
}: {
  row: RackRow;
  look: Look;
  capture: CaptureRack;
  onFile: () => void;
  onRemove: () => void;
  // Being filed from the sheet, before the server answers (Annie, 1 Dec): its line says so and
  // the hanger + steps aside.
  adding?: string | null;
}) {
  const crop = capture.image(row);
  const sources = crop ? imageSources(crop.renditions) : null;
  const read = capture.found(row);
  const photo = photoSrc(look);
  const hers = capture.suggested(row);
  const hersImage = pieceSources(hers?.image);
  return (
    <li data-testid={`capture-row-${row.key}`}>
      <CardRow
        piece={{
          label: row.name,
          category: row.category,
          categoryL2: row.categoryL2 ?? null,
          brand: null,
        }}
        maker={adding ?? (row.brand?.trim() || copy.row.fromPhoto)}
        dashed
        thumb={
          sources ? (
            <Image src={sources.src} srcSet={sources.srcSet} sizes="52px" alt="" aspect="4:5" />
          ) : read && photo ? (
            <CropThumb src={photo} box={read.box} natural={null} className="size-full" />
          ) : crop?.status === 'pending' ? (
            // Its crop is still being made: the row's loading state, never "no photo".
            <Skeleton className="aspect-[4/5] w-full" />
          ) : (
            <div aria-hidden className="flex aspect-[4/5] items-center justify-center">
              <Text size="small" tone="muted">
                {row.name.charAt(0)}
              </Text>
            </div>
          )
        }
        action={
          adding ? (
            <span
              role="status"
              aria-label={adding}
              data-testid={`capture-adding-${row.key}`}
              className="flex h-11 w-10 items-center justify-center"
            >
              <span className="size-4 animate-spin rounded-pill border-2 border-ink-faint border-t-transparent motion-reduce:animate-none" />
            </span>
          ) : (
            <RowDisc
              icon="hangerPlus"
              label={copy.row.file(row.name)}
              onClick={onFile}
              testId={`capture-file-${row.key}`}
            />
          )
        }
        swipe={{ label: lookbook.rack.remove(row.name), onRemove, hover: true }}
        below={
          hers ? (
            <div
              className="flex items-center gap-2.5"
              data-testid={`capture-looks-like-${row.key}`}
            >
              <span className="h-[34px] w-7 shrink-0 overflow-hidden rounded-[2px] bg-surface-sunk">
                {hersImage ? <Image sizes="28px" alt="" aspect="4:5" {...hersImage} /> : null}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-sans text-[11px] text-ink-faint">{copy.row.looksLike}</span>
                <span className="truncate font-display text-[15px] text-ink">{hers.label}</span>
              </span>
              <RowDisc
                icon="close"
                label={copy.row.notMine(hers.label)}
                onClick={() => capture.dismiss(row.key, hers.id)}
                testId={`capture-not-mine-${row.key}`}
              />
              <RowDisc
                icon="check"
                tone="sunk"
                label={copy.row.isMine(hers.label)}
                onClick={() => capture.match(row.key, hers, 'suggested')}
                testId={`capture-quick-match-${row.key}`}
              />
            </div>
          ) : null
        }
      />
    </li>
  );
}

// 03a, the found-piece sheet (Edit look redesign, 1 Dec; "Piece drawer", Shop tab design, 2 Dec):
// over the dimmed look, the piece's crop on a dashed outline, "{Category} · to find" and its name,
// then its choices — Add to wardrobe, Add to wishlist, Shop this piece (`onShop`, while the Shop
// is open) and Swap for one of mine. A click outside or Escape closes it with nothing changed.
// Native twin: FoundSheet in features/looks/CaptureRack.tsx.
export function FoundSheet({
  row,
  capture,
  onClose,
  onWardrobe,
  onWishlist,
  onShop,
  onSwap,
}: {
  row: RackRow | null;
  capture: CaptureRack;
  onClose: () => void;
  onWardrobe: (row: RackRow) => void;
  onWishlist: (row: RackRow) => void;
  // Absent while the Shop is shut: the row is not drawn.
  onShop?: (row: RackRow) => void;
  onSwap: (row: RackRow) => void;
}) {
  const then = (act: (r: RackRow) => void) => () => {
    if (!row) return;
    onClose();
    act(row);
  };
  const crop = row ? capture.image(row) : null;
  const sources = crop ? imageSources(crop.renditions) : null;
  return (
    <Sheet
      open={row !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      floating
      title={row?.name ?? ''}
      eyebrow={row ? copy.sheet.toFind(sheetOf(row)) : ''}
      eyebrowTone="muted"
      media={
        <span className="m-0.5 block h-[68px] w-14 overflow-hidden rounded-tile bg-surface-sunk outline-1 outline-warm-dash outline-offset-2 outline-dashed">
          {sources ? (
            <Image src={sources.src} srcSet={sources.srcSet} sizes="56px" alt="" aspect="4:5" />
          ) : null}
        </span>
      }
      rows={[
        { icon: 'hangerPlus', label: copy.sheet.wardrobe, onClick: then(onWardrobe) },
        { icon: 'heart', label: copy.sheet.wishlist, onClick: then(onWishlist) },
        ...(onShop
          ? [{ icon: 'shop' as const, label: copy.sheet.shop, onClick: then(onShop) }]
          : []),
        { icon: 'wardrobe', label: copy.sheet.swap, onClick: then(onSwap) },
      ]}
    />
  );
}

// The Pieces tab of a look from her photograph (Capture PRD 1c.3–1c.6; canvas 1c): the dashed
// Find the pieces card with "Skip, keep just the photo", the skeleton rows while Robes reads, the
// rack once it has, and the photo kept when there is nothing left on it. `children` are the rows.
export function CapturePieces({
  look,
  capture,
  children,
}: {
  look: Look;
  capture: CaptureRack;
  children: ReactNode;
}) {
  const { stage } = capture;
  const card = () => <FindCard look={look} onClick={capture.find} />;
  return (
    <div className="flex flex-col gap-2.5 pt-2" data-testid="capture-rack" data-stage={stage}>
      <Head {...(stage === 'finding' ? { status: copy.finding } : {})} />
      {stage === 'ask' || stage === 'photo' ? card() : null}
      {stage === 'finding' ? <FindingRows pieces={capture.finding} /> : null}
      {stage === 'failed' ? (
        <>
          <div className="flex items-center justify-between gap-3">
            <ErrorText>{capture.nothing ? copy.nothing : copy.failed}</ErrorText>
            <Button variant="outline" onClick={capture.find} data-testid="capture-retry">
              {copy.retry}
            </Button>
          </div>
          {card()}
        </>
      ) : null}
      {stage === 'rack' ? <ul className="flex flex-col gap-2.5">{children}</ul> : null}
      {stage === 'clear' ? (
        <p className="rounded-card border-[0.5px] border-rule-mid bg-surface-raised px-5 py-[18px] font-sans text-[13px] text-ink-muted leading-normal">
          {copy.clear}
        </p>
      ) : null}
    </div>
  );
}

// 01, Find the pieces (Edit look redesign, 1 Dec): one dashed card under the tabs — her photo with
// a hanger on it, From your photo, Find the pieces, "Optional · you can do this later", and a
// chevron disc. A click starts the read; she can leave at any time and the look keeps her photo.
// Native twin: FindCard in features/looks/CaptureRack.tsx.
function FindCard({ look, onClick }: { look: Look; onClick: () => void }) {
  const photo = photoSrc(look);
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="capture-find"
      aria-description={copy.card.later}
      className={`flex min-h-[76px] w-full items-center gap-3 rounded-xl border border-warm-line border-dashed bg-surface-raised py-1.5 pr-3 pl-1.5 text-left ${focus}`}
    >
      <span className="relative flex h-16 w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-sunk">
        {photo ? (
          <span
            aria-hidden
            className="absolute inset-0 bg-cover [background-position:50%_20%]"
            style={{ backgroundImage: `url(${JSON.stringify(photo)})` }}
          />
        ) : null}
        <span className="relative flex size-[26px] items-center justify-center rounded-pill bg-surface-raised text-ink">
          <Icon name="wardrobe" size={14} />
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium font-sans text-[8.5px] text-ink-faint uppercase tracking-[0.18em]">
          {copy.card.eyebrow}
        </span>
        <span className="font-display text-[17px] text-ink">{copy.card.title}</span>
        <span className="font-sans text-[11px] text-ink-faint">{copy.card.later}</span>
      </span>
      <span className="flex size-[30px] shrink-0 items-center justify-center rounded-pill border-[0.5px] border-rule-mid bg-surface-raised text-ink">
        <Icon name="forward" size={13} />
      </span>
    </button>
  );
}

// The loading rows while Robes finds a look's pieces: three bare rows, then one per piece as it is
// named. Find the pieces in her photograph and a draft from her words both wait on these (Annie,
// 2 Dec). Native twin: FindingRows in features/looks/CaptureRack.tsx.
export function FindingRows({
  pieces,
}: {
  pieces: readonly { label: string; category: string }[];
}) {
  return pieces.length ? (
    <div role="status" className="flex flex-col gap-1.5" data-testid="finding-rows">
      {foundKeys(pieces).map(({ key, piece }, i) => (
        <FindingRow key={key} delay={i * 180} piece={piece} />
      ))}
    </div>
  ) : (
    <div aria-hidden className="flex flex-col gap-1.5" data-testid="finding-rows">
      {['w-[58%]', 'w-[44%]', 'w-[52%]'].map((w, i) => (
        <FindingRow key={w} delay={i * 180} width={w} />
      ))}
    </div>
  );
}

// One loading row while Robes reads the photo (Edit look redesign 02): a found piece's dashed card,
// breathing. Once the read has found the piece it names it, its thumbnail still breathing while
// the crop is cut; until then two bars. Native twin: FindingRow in features/looks/CaptureRack.tsx.
function FindingRow({
  delay,
  width = 'w-1/2',
  piece,
}: {
  delay: number;
  width?: string;
  piece?: { label: string; category: string };
}) {
  return (
    <div
      data-testid={piece ? 'capture-finding-named' : 'capture-finding-row'}
      className="flex min-h-[76px] items-center gap-3 rounded-xl border border-warm-line border-dashed bg-surface-raised py-1.5 pl-1.5"
    >
      <span
        style={{ animationDelay: `${delay}ms` }}
        className="h-16 w-[52px] shrink-0 rounded-lg bg-surface-sunk motion-safe:animate-breathe"
      />
      {piece ? (
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium font-sans text-[8.5px] text-ink-faint uppercase tracking-[0.18em]">
            {piece.category}
          </span>
          <span className="truncate font-display text-[17px] text-ink">{piece.label}</span>
        </span>
      ) : (
        <span
          style={{ animationDelay: `${delay}ms` }}
          className="flex flex-1 flex-col gap-[9px] motion-safe:animate-breathe"
        >
          <span className="h-[7px] w-11 rounded-[2px] bg-surface-sunk" />
          <span className={`h-[11px] rounded-[2px] bg-surface-sunk ${width}`} />
        </span>
      )}
    </div>
  );
}
