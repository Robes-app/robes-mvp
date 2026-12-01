'use client';

import type { PieceImage as PieceImageData } from '@robes/contracts';
import { lookbook as copy, ui } from '@robes/copy';
import { nameNoBrand, type RackRow } from '@robes/core/looks';
import { Icon } from '@robes/icons/web';
import { Image } from '@robes/ui';
import { CardRow } from '@/components/wardrobe/piece-card';
import { NoPhoto } from '@/components/wardrobe/piece-image';
import { pieceSources } from '@/lib/image';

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
// click opens the piece. A swap by her hand carries no trace (Annie, 1 Dec: "if it's swapped, it's
// swapped"); a row Robes swapped from the prompt carries a second line, Swapped in for and the
// piece it replaced, with Undo, which puts that piece back with no toast (`swappedFor`). The
// native twin is mobile/src/features/looks/RackRow.tsx.
export function RackRowCard({
  row,
  image,
  styled,
  onSwap,
  onWish,
  onRemove,
  href,
  swappedFor,
}: {
  row: RackRow;
  swappedFor?: { name: string; image: PieceImageData | null; onUndo: () => void };
  image?: PieceImageData | null;
  // Where a click on the row goes: her piece's page, a wish's, a piece to find's.
  href?: string;
  styled?: string | null;
  onSwap?: () => void;
  onWish?: () => void;
  onRemove?: () => void;
}) {
  const brand = row.brand?.trim() || '';
  const name = nameNoBrand(row.name, brand);
  const sources = pieceSources(image);
  const proposal = row.proposal;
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
          styled ? (
            <span className="truncate font-sans text-[11px] text-ink-muted italic">{styled}</span>
          ) : null
        }
        {...(href ? { href } : {})}
        openLabel={copy.rack.open(name)}
        {...(onRemove ? { swipe: { label: copy.rack.remove(name), onRemove, hover: true } } : {})}
        {...(swappedFor ? { below: <SwappedFor {...swappedFor} /> } : {})}
      />
    </li>
  );
}

// The swapped card's second line (Annie, 1 Dec): the replaced piece's photo, "Swapped in for" over
// its name, and Undo in small caps at the right. Native twin: RackRow.tsx SwappedFor.
function SwappedFor({
  name,
  image,
  onUndo,
}: {
  name: string;
  image: PieceImageData | null;
  onUndo: () => void;
}) {
  const label = nameNoBrand(name, '');
  const sources = pieceSources(image);
  return (
    <div className="relative z-10 flex items-center gap-2.5" data-testid="swapped-for">
      <span className="block h-[34px] w-7 shrink-0 overflow-hidden rounded-sm bg-surface-sunk">
        {sources ? <Image sizes="28px" alt="" aspect="4:5" {...sources} /> : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-sans text-[11px] text-ink-faint">{copy.rack.swappedIn}</span>
        <span className="truncate font-display text-[15px] text-ink">{label}</span>
      </span>
      <button
        type="button"
        onClick={onUndo}
        aria-label={copy.rack.putBack(label)}
        data-testid="swapped-undo"
        className="min-h-11 font-medium font-sans text-[10px] text-ink uppercase tracking-[0.2em] underline underline-offset-4 focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        {ui.undo}
      </button>
    </div>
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
