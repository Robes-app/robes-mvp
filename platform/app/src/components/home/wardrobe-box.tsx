'use client';

import { useApi } from '@robes/api-client/react';
import { wardrobeBox as copy, wardrobeBoxLine } from '@robes/copy';
import { type BoxView, stageReached, WARDROBE_STAGES, wardrobeBox } from '@robes/core/wardrobe-box';
import { Icon } from '@robes/icons/web';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';
import { AddPiecesSheet } from '@/components/wardrobe/add/add-pieces-sheet';

// The rotating prompt turns once per visit to Home, from a random start so no prompt always leads.
let visits = Math.floor(Math.random() * 7);
export const homeVisit = (): number => visits;

// Home's wardrobe box (PRD "Your wardrobe box", 14 Dec 2026; design canvas iteration 3): the
// eyebrow, her count over the next stage and the round cream +; one line; the four-stage tracker,
// Stylist the only stage she can tap. The + opens the Add pieces sheet over Home, which files as it
// does from the Wardrobe. Native twin: mobile/src/features/home/WardrobeBox.tsx.
export function WardrobeBox() {
  const router = useRouter();
  const { track } = useAnalytics().analytics;
  // Each visit reads the count again: pieces added elsewhere.
  const query = useApi('wardrobe.box', undefined, { refetchOnMount: 'always' });
  const [visit] = useState(() => {
    visits += 1;
    return visits;
  });
  const [preview, setPreview] = useState(false);
  const [adding, setAdding] = useState(false);
  const data = query.data;
  const view = data ? wardrobeBox(data.pieces, data.liberty, visit) : null;
  const viewed = useRef(false);
  useEffect(() => {
    if (!view || !data || viewed.current) return;
    viewed.current = true;
    track('wardrobe_box_viewed', { piece_count: data.pieces, next_unlock: view.current });
  }, [view, data, track]);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!data) return;
    const before = seen.current;
    seen.current = data.pieces;
    const reached = before === null ? null : stageReached(before, data.pieces);
    if (reached) track('unlock_reached', { stage: reached });
  }, [data, track]);

  if (!view || !data) return null;
  return (
    <>
      <BoxCard
        view={view}
        preview={preview}
        onAdd={() => {
          track('wardrobe_box_add_tapped', { piece_count: data.pieces });
          track('add_pieces_drawer_opened', { source: 'home_box' });
          setAdding(true);
        }}
        onPreview={() => {
          if (!preview) track('stylist_preview_tapped', { piece_count: data.pieces });
          setPreview((p) => !p);
        }}
        onOpenLooks={() => {
          track('liberty_looks_opened');
          router.push('/looks?tab=suggested');
        }}
      />
      <AddPiecesSheet open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

function Counter({ view }: { view: BoxView }) {
  return (
    <span
      className="font-sans text-[13px] text-ink-faint tabular-nums"
      data-testid="wardrobe-box-counter"
    >
      <span aria-hidden>
        <span className="font-medium text-ink">{view.count}</span> / {view.goal}
      </span>
      <span className="sr-only">{copy.counterSpoken(view.count, view.goal)}</span>
    </span>
  );
}

function Line({ roman, italic, rose }: { roman: string | null; italic: string; rose: boolean }) {
  return (
    <p
      className="truncate font-display text-[17px] text-ink leading-5"
      data-testid="wardrobe-box-line"
    >
      {roman ? `${roman} ` : null}
      <em className={rose ? 'text-accent-warm' : 'text-ink-muted'}>{italic}</em>
    </p>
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
  const progress = view.phase === 'progress';
  const line = preview ? { roman: null, italic: copy.preview } : wardrobeBoxLine(view.line);
  const corner = 'flex size-11 flex-none items-center justify-center -my-1.5 -mr-2';
  return (
    <section
      className="flex h-[126px] flex-col justify-between rounded-xl border-[0.5px] border-rule-mid bg-surface-raised px-4 pt-3 pb-2.5"
      aria-label={copy.eyebrow}
      data-testid="wardrobe-box"
    >
      <div className="flex h-8 items-center gap-3">
        <h2 className="flex-1 font-medium font-sans text-[10px] text-accent-warm uppercase tracking-[0.24em]">
          {copy.eyebrow}
        </h2>
        {preview ? (
          <span className="font-sans text-[13px] text-ink-faint">{copy.previewCounter}</span>
        ) : (
          <Counter view={view} />
        )}
        {view.phase === 'styling' ? (
          <span className={corner} role="img" aria-label={copy.stylingLabel}>
            <Seal size={24} solid={false} />
          </span>
        ) : (
          <button
            type="button"
            className={corner}
            aria-label={
              view.phase === 'ready' ? copy.openLooks : preview ? copy.closePreview : copy.add
            }
            onClick={view.phase === 'ready' ? onOpenLooks : preview ? onPreview : onAdd}
            data-testid={
              view.phase === 'ready'
                ? 'wardrobe-box-looks'
                : preview
                  ? 'wardrobe-box-close'
                  : 'wardrobe-box-add'
            }
          >
            <span
              className={`flex size-8 items-center justify-center rounded-full ${view.phase === 'ready' ? 'bg-accent-warm text-surface-raised' : 'bg-surface-sunk text-ink'}`}
            >
              <Icon
                name={view.phase === 'ready' ? 'forward' : preview ? 'close' : 'plus'}
                size={14}
              />
            </span>
          </button>
        )}
      </div>
      <Line roman={line.roman} italic={line.italic} rose={preview || !progress} />
      <Tracker view={view} labels preview={preview} onPreview={progress ? onPreview : undefined} />
    </section>
  );
}

// Liberty's seal: an outline L until fifty pieces, then solid rose.
function Seal({ size = 14, solid }: { size?: number; solid: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex flex-none items-center justify-center rounded-full border border-accent-warm font-display italic leading-none ${solid ? 'bg-accent-warm text-surface-raised' : 'bg-surface-raised text-accent-warm'}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.72) }}
    >
      L
    </span>
  );
}

// Four equal segments, a 3px bar over each stage's italic name (labels on Home; the Wardrobe's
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
  const current = WARDROBE_STAGES.indexOf(view.current);
  return (
    <div className={`grid grid-cols-4 gap-1 ${labels ? '-mx-[7px]' : ''}`}>
      {WARDROBE_STAGES.map((stage, i) => {
        const liberty = stage === 'liberty';
        const bar = (
          <span className="relative block h-[3px] overflow-hidden rounded-[2px] bg-surface-sunk">
            <span
              className={`absolute inset-y-0 left-0 rounded-[2px] ${liberty ? 'bg-accent-warm' : 'bg-ink'}`}
              style={{ width: `${Math.round((view.fills[i] ?? 0) * 1000) / 10}%` }}
            />
          </span>
        );
        if (!labels) return <div key={stage}>{bar}</div>;
        const tone = liberty ? 'text-accent-warm' : i <= current ? 'text-ink' : 'text-ink-faint';
        const label = (
          <span
            className={`flex items-center gap-1 whitespace-nowrap font-display text-[15px] italic leading-none ${tone}`}
          >
            {liberty ? <Seal solid={view.phase !== 'progress'} /> : null}
            <span
              className={
                liberty && onPreview
                  ? 'underline decoration-accent-warm decoration-dotted underline-offset-[3px]'
                  : ''
              }
            >
              {copy.stages[stage]}
            </span>
            {liberty && onPreview ? <Icon name="forward" size={11} /> : null}
          </span>
        );
        const cell =
          'flex h-11 min-w-0 flex-col justify-between border px-[7px] pt-2 pb-[7px] text-left';
        if (liberty && onPreview) {
          return (
            <button
              key={stage}
              type="button"
              aria-label={copy.previewLabel}
              aria-pressed={preview}
              onClick={onPreview}
              className={`${cell} rounded-lg ${preview ? 'border-selected-line bg-selected' : 'border-transparent'}`}
              data-testid="wardrobe-box-stylist"
            >
              {bar}
              {label}
            </button>
          );
        }
        return (
          <div key={stage} className={`${cell} border-transparent`}>
            {bar}
            {label}
          </div>
        );
      })}
    </div>
  );
}

// The Wardrobe's progress card under the filters while she has fewer than fifty pieces (PRD, Flow
// step 3): the same line and counter as Home's box, the tracker without its labels.
export function WardrobeProgress({ pieces }: { pieces: number }) {
  const view = wardrobeBox(pieces, 'styling', homeVisit());
  if (view?.phase !== 'progress') return null;
  const line = wardrobeBoxLine(view.line);
  return (
    <div
      className="flex flex-col gap-2.5 rounded-xl border-[0.5px] border-rule-mid bg-surface-raised px-4 py-3"
      data-testid="wardrobe-progress"
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <Line roman={line.roman} italic={line.italic} rose={false} />
        </div>
        <Counter view={view} />
      </div>
      <Tracker view={view} labels={false} />
    </div>
  );
}
