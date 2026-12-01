'use client';

import type { PieceImage as PieceImageData } from '@robes/contracts';
import { lookbook as copy } from '@robes/copy';
import { nameNoBrand, type RackRow, type RowNote, theName } from '@robes/core/looks';
import { Icon } from '@robes/icons/web';
import { Image } from '@robes/ui';
import { CardRow } from '@/components/wardrobe/piece-card';
import { NoPhoto } from '@/components/wardrobe/piece-image';
import { pieceSources } from '@/lib/image';

export type RowMark = RowNote | { kind: 'added' };

// A row's one action (Edit look redesign, Piece row states, 1 Dec): a 30px white disc on a fine
// edge, in a 40 × 44 target. Native twin: RackRow.tsx RowDisc.
function RowDisc({
  icon,
  label,
  onClick,
}: {
  icon: 'wardrobe';
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-11 w-10 items-center justify-center rounded-pill focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
    >
      <span className="flex size-[30px] items-center justify-center rounded-pill border-[0.5px] border-rule-mid bg-surface-raised text-ink">
        <Icon name={icon} size={15} />
      </span>
    </button>
  );
}

// One piece on a look's rack: the shared piece row (CardRow) with the look's own say (Edit look
// redesign, Piece row states, 1 Dec). Status is carried by the card: her piece sits on a solid
// edge with the sage tick, the swap hanger and ›; a wish on a solid edge with its filled rose
// heart and ›; a piece to find (a Shop piece) on a dashed edge with its heart, price and ›. The
// web has no swipe: a × on hover takes it off this look (`onRemove`; Undo lives in the toast). A
// click opens the piece. A row the prompt changed reads warm with an ink dot at its edge. The
// native twin is mobile/src/features/looks/RackRow.tsx.
export function RackRowCard({
  row,
  image,
  mark,
  styled,
  onSwap,
  onWish,
  onRemove,
  href,
  wasImage,
}: {
  row: RackRow;
  image?: PieceImageData | null;
  // The photograph of the piece a change swapped out, for the Swapped pill (docked prompt T3).
  wasImage?: PieceImageData | null;
  // Where a click on the row goes: her piece's page, a wish's, a piece to find's.
  href?: string;
  mark?: RowMark | null;
  styled?: string | null;
  onSwap?: () => void;
  onWish?: () => void;
  onRemove?: () => void;
}) {
  const brand = row.brand?.trim() || '';
  const name = nameNoBrand(row.name, brand);
  const sources = pieceSources(image);
  const proposal = row.proposal;
  // A swapped piece shows the Swapped pill instead (docked prompt PRD T3).
  const markText =
    mark?.kind === 'back' ? copy.rack.backIn : mark?.kind === 'added' ? copy.rack.added : null;
  const price = proposal && !proposal.wishlisted ? proposal.pricePoint?.trim() || '' : '';
  // A piece to find reads heart · price · › (the action first, then the price).
  const actions = proposal ? (
    <div className="flex items-center">
      {onWish ? (
        <button
          type="button"
          onClick={proposal.wishlisted ? undefined : onWish}
          aria-label={copy.rack.save(name)}
          aria-pressed={!!proposal.wishlisted}
          title={copy.rack.save(name)}
          className={`flex h-11 w-10 items-center justify-center rounded-pill focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${proposal.wishlisted ? 'text-accent-warm' : 'text-ink-muted'}`}
        >
          <Icon name="heart" size={16} filled={!!proposal.wishlisted} />
        </button>
      ) : null}
      {price ? (
        <span className="font-sans text-[11px] text-ink-faint">
          <span aria-hidden>{price}</span>
          <span className="sr-only">{[copy.rack.notYours, price].join(' · ')}</span>
        </span>
      ) : null}
    </div>
  ) : onSwap ? (
    <RowDisc icon="wardrobe" label={copy.rack.swap(name)} onClick={onSwap} />
  ) : null;
  return (
    <li data-testid={`rack-row-${row.key}`}>
      <CardRow
        piece={{
          label: name,
          category: row.category,
          categoryL2: row.categoryL2 ?? null,
          brand: brand || null,
        }}
        thumb={
          sources ? (
            <Image sizes="52px" alt="" aspect="4:5" {...sources} />
          ) : (
            <NoPhoto className="aspect-[4/5]" size={18} />
          )
        }
        {...(row.role ? { role: copy.rack.roles[row.role] } : {})}
        maker={shopMaker(row, brand)}
        dashed={!!proposal && !proposal.wishlisted}
        owned={!!row.pieceId}
        action={actions}
        lines={
          markText || styled || mark?.kind === 'was' ? (
            <>
              {mark?.kind === 'was' ? <SwappedPill name={mark.name} image={wasImage} /> : null}
              {markText ? (
                <span className="truncate font-sans text-[11px] text-ink-muted">{markText}</span>
              ) : null}
              {styled ? (
                <span className="truncate font-sans text-[11px] text-ink-muted italic">
                  {styled}
                </span>
              ) : null}
            </>
          ) : null
        }
        {...(href ? { href } : {})}
        openLabel={copy.rack.open(name)}
        highlight={mark !== null && mark !== undefined}
        {...(onRemove ? { swipe: { label: copy.rack.remove(name), onRemove, hover: true } } : {})}
      />
    </li>
  );
}

// A Shop piece (one Robes proposes new, not a wish or a found piece) reads "{brand} · Shop" in
// every context (docked prompt PRD W6); anything else its brand, or a find's retailer.
// Native twin: RackRow.tsx shopMaker.
function shopMaker(row: RackRow, brand: string): string {
  const p = row.proposal;
  const maker = brand || p?.retailerHint?.trim() || '';
  return p && !p.wishlisted && !p.capture && maker ? copy.rack.shop(maker) : maker;
}

// The Swapped pill under a piece a change swapped in (docked prompt PRD T3): a faded round
// thumbnail of the piece it replaced, an arrow, then "Swapped"; the full line is its label.
// Native twin: RackRow.tsx SwappedPill.
function SwappedPill({ name, image }: { name: string; image: PieceImageData | null | undefined }) {
  const sources = pieceSources(image);
  return (
    <span
      role="img"
      aria-label={copy.rack.swappedFor(theName(name))}
      data-testid="swapped-pill"
      className="inline-flex w-fit items-center gap-1 rounded-pill bg-surface-sunk py-0.5 pr-2 pl-0.5 font-sans text-[11px] text-ink"
    >
      <span className="size-4 shrink-0 overflow-hidden rounded-full opacity-50">
        {sources ? (
          <Image sizes="16px" alt="" aspect="1:1" {...sources} />
        ) : (
          <NoPhoto className="size-4" size={10} />
        )}
      </span>
      <Icon name="forward" size={9} />
      {copy.rack.swapped}
    </span>
  );
}
