'use client';

import { wardrobe } from '@robes/copy';
import { nameWithoutBrand, pieceEyebrow } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/web';
import Link from 'next/link';
import { type PointerEvent, type ReactNode, useRef, useState } from 'react';

const copy = wardrobe.card;
const focus =
  'focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

export interface CardPiece {
  id: string;
  label: string;
  category: string;
  categoryL2: string | null;
  brand: string | null;
}

export interface CardStatus {
  text: string;
  // "Never worn" and a wish's "Not yours yet" read in the warm rose.
  warm: boolean;
  // A failed read is an error, not a label: sentence case, in danger, with its icon.
  error?: boolean;
}

// A row's quiet status line under its name (a piece still being read, a failed read). Native twin:
// mobile/src/features/wardrobe/PieceCard.tsx.
export function statusLine(status: CardStatus) {
  return status.error ? (
    <p className="flex items-center gap-1.5 font-sans text-danger text-xs">
      <Icon name="alert" size={14} className="shrink-0" />
      {status.text}
    </p>
  ) : (
    <p
      className={`font-normal font-sans text-[10px] tracking-[0.22em] uppercase ${
        status.warm ? 'text-accent-warm' : 'text-ink-muted'
      }`}
    >
      {status.text}
    </p>
  );
}

// A piece's one toggle (Shop tab design, 2 Dec, "Piece card" and the piece pages): the Hero Rack
// star on a piece she owns, the heart on a wish and on a Shop piece. On a tile it is the bare 15px
// glyph in a 34 × 44 target beside the text, never on the photo; in a piece page's bar a 44 round
// white button on a hairline. On, it is filled in the deep rose. Native twin:
// mobile/src/features/wardrobe/PieceCard.tsx.
export function PieceToggle({
  icon,
  on,
  label,
  onToggle,
  place,
  testId,
}: {
  icon: 'star' | 'heart';
  on: boolean;
  label: string;
  onToggle: () => void;
  place: 'tile' | 'bar';
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={onToggle}
      data-testid={testId}
      className={`relative z-10 inline-flex shrink-0 items-center justify-center ${
        place === 'tile'
          ? '-mt-2 h-11 w-[34px]'
          : 'size-11 rounded-pill border-[0.5px] border-rule-mid bg-surface-raised'
      } ${on ? 'text-accent-warm' : 'text-ink'} ${focus}`}
    >
      <Icon name={icon} size={place === 'tile' ? 15 : 16} filled={on} />
    </button>
  );
}

// The Hero Rack star: on a tile, or in her piece's bar.
export function StarButton({
  label,
  on,
  onToggle,
  tile = false,
}: {
  label: string;
  on: boolean;
  onToggle: () => void;
  tile?: boolean;
}) {
  return (
    <PieceToggle
      icon="star"
      on={on}
      label={on ? copy.unstar(label) : copy.star(label)}
      onToggle={onToggle}
      place={tile ? 'tile' : 'bar'}
    />
  );
}

const OPEN_AT = 88;
const ASK_AT = 160;

// Swipe to let go (legacy _wrSwipeInit): a drag slides the face over the action; past 44px it
// rests open at 88, past 160 it acts; a click on an open row closes it. The action reads Remove (a
// wish) or Delete (a piece she owns, which asks first). Keyboard users reach it by tabbing to it.
function SwipeRow({
  children,
  removeText = copy.swipeRemove,
  removeLabel,
  onRemove,
}: {
  children: ReactNode;
  removeText?: string;
  removeLabel: string;
  onRemove: () => void;
}) {
  const [dx, setDx] = useState(0);
  const [focused, setFocused] = useState(false);
  const drag = useRef<{ x: number; y: number; dx: number; active: boolean } | null>(null);
  const swallow = useRef(false);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    drag.current = { x: e.clientX, y: e.clientY, dx, active: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    if (!d.active) {
      if (Math.abs(mx) < 8 || Math.abs(mx) < Math.abs(e.clientY - d.y)) return;
      d.active = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDx(Math.max(-ASK_AT - 20, Math.min(0, d.dx + mx)));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active) return;
    swallow.current = true;
    if (dx <= -ASK_AT) {
      setDx(0);
      onRemove();
    } else setDx(dx <= -44 ? -OPEN_AT : 0);
  };
  const shown = dx !== 0 || focused;
  return (
    <div className={`relative overflow-hidden rounded-xl ${shown ? 'bg-accent-warm' : ''}`}>
      <button
        type="button"
        onClick={() => {
          setDx(0);
          onRemove();
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-label={removeLabel}
        className={`absolute inset-y-0 right-0 w-[88px] font-sans text-[10px] font-medium tracking-[0.2em] text-bg uppercase ${
          shown ? '' : 'opacity-0'
        } ${focus}`}
      >
        {removeText}
      </button>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a gesture layer; the Remove button and the row's links are the keyboard and screen-reader paths. */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null;
          setDx(0);
        }}
        // A link's native drag would cancel the swipe's pointer events.
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          // A drag never opens the piece, and a click on an open row only closes it.
          if (swallow.current || dx !== 0) {
            swallow.current = false;
            setDx(0);
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        style={{ transform: `translateX(${focused && dx === 0 ? -OPEN_AT : dx}px)` }}
        className="relative touch-pan-y select-none motion-safe:transition-transform motion-safe:duration-300"
      >
        {children}
      </div>
    </div>
  );
}

// What a row says at its right (Front Door canvas 3b and the Rack): an owned piece's wears behind
// a calendar ("New" before the first), a wish's price, a piece to find's price behind a bag or —
// on a look — a wish's price behind a heart. `label` is what a reader hears.
export interface RowMeta {
  icon?: 'calendar' | 'heart' | 'shop';
  text?: string;
  label: string;
}

// ONE piece row for every list of pieces (Front Door canvas 3b, PRD §6.1/§7.2): the Wardrobe's
// Owned and Wishlist, a look's Rack, the Shop to come. Its own lifted white card (`shadow-row`),
// the photo flush left at 52 wide, the category (and a look's role) in small caps, the serif name
// on one line and the brand under it, then the meta, any action and ›. The whole card opens the
// piece through a stretched link; the actions sit above it. `lines` carries a row's quiet extras.
// The native twin is CardRow in mobile/src/features/wardrobe/PieceCard.tsx.
export function CardRow({
  piece,
  thumb,
  role,
  maker,
  dashed = false,
  meta,
  action,
  lines,
  below,
  href,
  openLabel,
  highlight = false,
  owned = false,
  swipe,
}: {
  piece: Omit<CardPiece, 'id'>;
  thumb: ReactNode;
  // A look's role for the piece, after the category in the small caps.
  role?: string;
  // The line under the name; the brand unless the row says otherwise (a find's retailer).
  maker?: string;
  dashed?: boolean;
  meta?: RowMeta | null;
  action?: ReactNode;
  lines?: ReactNode;
  // A second line of the card under its face, from the text column on (a found piece's "Looks
  // like your …", Capture PRD 1c.6).
  below?: ReactNode;
  href?: string;
  openLabel?: string;
  // A row the prompt changed: the warm fill and an ink dot at its edge.
  highlight?: boolean;
  // Hers, on a look: the sage tick on the thumbnail (Edit look redesign 1 Dec). The Wardrobe's own
  // rows are all hers and carry none.
  owned?: boolean;
  // A look's rows (`hover`): the web has no swipe, so a × shows on hover at the row's right end
  // and does the same (Edit look redesign 1 Dec).
  swipe?: { text?: string; label: string; onRemove: () => void; hover?: boolean };
}) {
  const name = nameWithoutBrand(piece.label, piece.brand);
  const eye = pieceEyebrow({ ...piece, brand: null });
  const eyebrow = [eye.category, role ?? ''].filter(Boolean).join(' · ');
  const under = maker ?? piece.brand?.trim() ?? '';
  const face = (
    <div
      className={`relative flex min-h-[76px] items-center gap-3 py-1.5 pr-3 pl-1.5 ${highlight ? 'bg-selected' : 'bg-surface-raised'}`}
    >
      <div className="relative shrink-0">
        <div className="flex h-16 w-[52px] flex-col justify-center overflow-hidden rounded-lg bg-surface-sunk">
          {thumb}
        </div>
        {owned ? (
          <span
            aria-hidden
            data-testid="card-owned"
            className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-pill bg-sage text-surface-raised"
          >
            <Icon name="check" size={10} />
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-2.5">
        <span className="truncate font-medium font-sans text-[9px] text-ink-faint uppercase tracking-[0.18em]">
          {eyebrow}
        </span>
        <h3 className="mt-0.5 truncate font-display font-normal text-[16px] text-ink leading-[1.25]">
          {href ? (
            <Link
              href={href}
              draggable={false}
              aria-label={openLabel ?? piece.label}
              className={`after:absolute after:inset-0 ${focus}`}
            >
              {name}
            </Link>
          ) : (
            name
          )}
        </h3>
        {under ? (
          <span className="truncate font-sans text-[11px] text-ink-faint">{under}</span>
        ) : null}
        {lines}
      </div>
      {meta ? (
        <span className="flex shrink-0 items-center gap-1 font-sans text-[11px] text-ink-faint">
          {meta.icon ? <Icon name={meta.icon} size={12} filled={meta.icon === 'heart'} /> : null}
          {meta.text ? <span aria-hidden>{meta.text}</span> : null}
          <span className="sr-only">{meta.label}</span>
        </span>
      ) : null}
      {action ? <div className="relative z-10 flex shrink-0 items-center">{action}</div> : null}
      {href ? <Icon name="forward" size={14} className="shrink-0 text-ink-faint" /> : null}
      {swipe?.hover ? (
        <button
          type="button"
          onClick={swipe.onRemove}
          aria-label={swipe.label}
          title={swipe.label}
          className={`relative z-10 flex size-10 shrink-0 items-center justify-center rounded-pill text-ink-muted opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 ${focus}`}
        >
          <Icon name="close" size={14} />
        </button>
      ) : null}
    </div>
  );
  return (
    <div
      className={`group relative rounded-xl bg-surface-raised ${dashed ? 'border border-warm-line border-dashed' : 'border-[0.5px] border-rule-mid'}`}
    >
      {highlight ? (
        <span
          aria-hidden
          className="absolute top-1/2 -left-1 z-10 size-2 -translate-y-1/2 rounded-pill bg-ink"
        />
      ) : null}
      <div className="overflow-hidden rounded-xl">
        {swipe && !swipe.hover ? (
          <SwipeRow
            {...(swipe.text ? { removeText: swipe.text } : {})}
            removeLabel={swipe.label}
            onRemove={swipe.onRemove}
          >
            {face}
          </SwipeRow>
        ) : (
          face
        )}
        {below ? (
          <div className="border-hairline border-t-[0.5px] px-3 pt-[9px] pb-2.5">{below}</div>
        ) : null}
      </div>
    </div>
  );
}

// What a tile says on its last line: an owned piece's wears behind the calendar ("New" before the
// first), a wish's or a Shop piece's price, or a piece's read failing. `label` is what a reader
// hears where the text alone would not say it.
export interface TileDetail {
  text: string;
  icon?: 'calendar';
  label?: string;
  error?: boolean;
}

// ONE tile for a piece in a grid (Shop tab design, 2 Dec, "Piece card"): Wardrobe › Owned, Wishlist
// and Shop, and the picker's SHOP tab. A white card on a hairline; the photograph 3:4, inset 6;
// under it the brand in the deep rose (left out when there is none), the serif name on one line
// and one detail line; right of the text, off the photograph, the state's toggle — the star on
// her own piece, the heart on a wish or a Shop piece. Photo and text open the piece through one
// stretched link; in the picker the photograph is the pick instead (`photo` is then its button),
// a click on the words picks too (`onPick`; sheet taps brief, 9 Dec) and `selected` turns the
// card's edge warm. Native twin: CardTile in
// mobile/src/features/wardrobe/PieceCard.tsx.
export function CardTile({
  piece,
  photo,
  detail,
  href,
  openLabel,
  toggle,
  selected = false,
  onPick,
}: {
  piece: CardPiece;
  photo: ReactNode;
  detail: TileDetail;
  href?: string;
  openLabel?: string;
  toggle?: ReactNode;
  selected?: boolean;
  // In a picker: the words pick as the photograph's button does.
  onPick?: () => void;
}) {
  const name = nameWithoutBrand(piece.label, piece.brand);
  const brand = pieceEyebrow(piece).brand;
  return (
    <div
      className={`relative flex min-w-0 flex-col overflow-hidden rounded-soft border bg-surface-raised ${
        selected ? 'border-selected-line' : 'border-hairline hover:border-border-control'
      }`}
    >
      <div className="mx-1.5 mt-1.5 overflow-hidden rounded-crisp bg-surface-raised">{photo}</div>
      <div className={`flex items-start pt-2 pb-2.5 pl-2.5 ${toggle ? '' : 'pr-2.5'}`}>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: a pointer shortcut; the photograph's button is the pick for keyboards and readers. */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: as above. */}
        <div
          className={`flex min-w-0 flex-1 flex-col gap-0.5 ${onPick ? 'cursor-pointer' : ''}`}
          onClick={onPick}
        >
          {brand ? (
            <p className="truncate font-medium font-sans text-[9px] text-accent-warm uppercase tracking-[0.18em]">
              {brand}
            </p>
          ) : null}
          <h3 className="truncate font-display font-normal text-[16px] text-ink leading-[19px]">
            {href ? (
              <Link
                href={href}
                draggable={false}
                {...(openLabel ? { 'aria-label': openLabel } : {})}
                className={`after:absolute after:inset-0 ${focus}`}
              >
                {name}
              </Link>
            ) : (
              name
            )}
          </h3>
          {detail.error ? (
            <p className="flex items-center gap-1 truncate font-sans text-[11px] text-danger leading-[15px]">
              <Icon name="alert" size={12} className="shrink-0" />
              {detail.text}
            </p>
          ) : (
            <p className="flex items-center gap-[5px] truncate font-sans text-[11px] text-ink-muted leading-[15px]">
              {detail.icon ? <Icon name={detail.icon} size={11} className="shrink-0" /> : null}
              <span aria-hidden={detail.label ? true : undefined}>{detail.text}</span>
              {detail.label ? <span className="sr-only">{detail.label}</span> : null}
            </p>
          )}
        </div>
        {toggle}
      </div>
    </div>
  );
}

// A tile's photograph as the pick, in a picker (Shop tab design, 2 Dec, note eng1): the whole
// photo is the button, carrying the 20px tick circle top right — warm fill on the warm ring once
// ticked. The tile's own toggle stays a separate control beside the text. Native twin:
// mobile/src/features/wardrobe/PieceCard.tsx.
export function PickPhoto({
  on,
  label,
  onToggle,
  testId,
  children,
}: {
  on: boolean;
  label: string;
  onToggle: () => void;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onToggle}
      data-testid={testId}
      className="relative block w-full text-left focus-visible:outline-[1.5px] focus-visible:outline-focus-ring focus-visible:-outline-offset-2"
    >
      {children}
      <span
        aria-hidden
        className={`absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-pill border text-ink ${
          on ? 'border-selected-line bg-selected' : 'border-surface-raised bg-surface-raised/70'
        }`}
      >
        {on ? <Icon name="check" size={11} /> : null}
      </span>
    </button>
  );
}

// The star in a picker (sheet taps brief, 9 Dec): a favourite can't be changed there, so only a
// favourite shows it, filled and still; any other piece shows nothing. Native twin: FavouriteMark
// in mobile/src/features/wardrobe/PieceCard.tsx.
export function FavouriteMark({ label, on }: { label: string; on: boolean }) {
  if (!on) return null;
  return (
    <span
      role="img"
      aria-label={copy.favourite(label)}
      title={copy.favourite(label)}
      className="-mt-2 inline-flex h-11 w-[34px] shrink-0 items-center justify-center text-ink"
    >
      <Icon name="star" size={15} filled />
    </span>
  );
}

// The filled heart on a wish's row (canvas 3b): bare in the rose after the price; a click lets the
// wish go.
export function HeartButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`relative z-10 inline-flex size-6 items-center justify-center rounded-pill text-accent-warm after:absolute after:-inset-2 hover:text-ink ${focus}`}
    >
      <Icon name="heart" size={14} filled />
    </button>
  );
}
