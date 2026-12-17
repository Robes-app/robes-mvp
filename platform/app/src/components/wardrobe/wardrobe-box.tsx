'use client';

import { useApi } from '@robes/api-client/react';
import { wardrobeBox as copy, wardrobeBoxLine } from '@robes/copy';
import {
  type BoxView,
  LIBERTY_AT,
  stageReached,
  WARDROBE_STAGES,
  wardrobeBox,
} from '@robes/core/wardrobe-box';
import { Icon } from '@robes/icons/web';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';

// The rotating prompt turns once per visit to the Wardrobe, from a random start so no prompt always
// leads.
let visits = Math.floor(Math.random() * 7);

// The wardrobe box (PRD "Your wardrobe box", 14 Dec 2026; moved off Home onto the Wardrobe, Annie
// 16 Dec): the eyebrow and her count over the next stage; one line; the four-stage tracker, Stylist
// the only stage she can tap. It sits under the filters on unfiltered Owned, and above the empty
// state at none. Her count is the Wardrobe's own (`wardrobe.summary`, which an add refreshes);
// `wardrobe.box` is read for Liberty's looks only once she has fifty. The header's + adds, so the
// box has none. Native twin: mobile/src/features/wardrobe/WardrobeBox.tsx.
export function WardrobeBox({ pieces }: { pieces: number }) {
  const router = useRouter();
  const { track } = useAnalytics().analytics;
  const full = pieces >= LIBERTY_AT;
  const query = useApi('wardrobe.box', undefined, { enabled: full, refetchOnMount: 'always' });
  const [visit] = useState(() => {
    visits += 1;
    return visits;
  });
  const [preview, setPreview] = useState(false);
  const liberty = full ? query.data?.liberty : 'styling';
  const view = liberty ? wardrobeBox(pieces, liberty, visit) : null;
  const viewed = useRef(false);
  useEffect(() => {
    if (!view || viewed.current) return;
    viewed.current = true;
    track('wardrobe_box_viewed', { piece_count: pieces, next_unlock: view.current });
  }, [view, pieces, track]);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = pieces;
    const reached = before === null ? null : stageReached(before, pieces);
    if (reached) track('unlock_reached', { stage: reached });
  }, [pieces, track]);

  if (!view) return null;
  return (
    <BoxCard
      view={view}
      preview={preview}
      onPreview={() => {
        if (!preview) track('stylist_preview_tapped', { piece_count: pieces });
        setPreview((p) => !p);
      }}
      onOpenLooks={() => {
        track('liberty_looks_opened');
        router.push('/looks?tab=suggested');
      }}
    />
  );
}

function Counter({ view }: { view: BoxView }) {
  return (
    <span
      className="font-sans text-[13px] text-ink-faint leading-5 tabular-nums"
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
    <p className="font-display text-[17px] text-ink leading-5" data-testid="wardrobe-box-line">
      {roman ? `${roman} ` : null}
      <em className={rose ? 'text-accent-warm' : 'text-ink-muted'}>{italic}</em>
    </p>
  );
}

export function BoxCard({
  view,
  preview,
  onPreview,
  onOpenLooks,
}: {
  view: BoxView;
  preview: boolean;
  onPreview: () => void;
  onOpenLooks: () => void;
}) {
  const progress = view.phase === 'progress';
  const line = preview ? { roman: null, italic: copy.preview } : wardrobeBoxLine(view.line);
  const corner = 'flex size-11 flex-none items-center justify-center -my-1.5 -mr-2';
  return (
    <section
      className="flex flex-col gap-1.5 rounded-xl border-[0.5px] border-rule-mid bg-surface-raised px-4 pt-3 pb-2.5"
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
        ) : view.phase === 'ready' || preview ? (
          <button
            type="button"
            className={corner}
            aria-label={view.phase === 'ready' ? copy.openLooks : copy.closePreview}
            onClick={view.phase === 'ready' ? onOpenLooks : onPreview}
            data-testid={view.phase === 'ready' ? 'wardrobe-box-looks' : 'wardrobe-box-close'}
          >
            <span
              className={`flex size-8 items-center justify-center rounded-full ${view.phase === 'ready' ? 'bg-accent-warm text-surface-raised' : 'bg-surface-sunk text-ink'}`}
            >
              <Icon name={view.phase === 'ready' ? 'forward' : 'close'} size={14} />
            </span>
          </button>
        ) : null}
      </div>
      <Line roman={line.roman} italic={line.italic} rose={preview || !progress} />
      <Tracker view={view} preview={preview} onPreview={progress ? onPreview : undefined} />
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

// Four equal segments, a 3px bar over each stage's italic name. Liberty's segment is always rose.
function Tracker({
  view,
  preview = false,
  onPreview,
}: {
  view: BoxView;
  preview?: boolean;
  onPreview?: (() => void) | undefined;
}) {
  const current = WARDROBE_STAGES.indexOf(view.current);
  return (
    <div className="-mx-[7px] grid grid-cols-4 gap-1">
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
