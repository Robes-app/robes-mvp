'use client';

import { useApi, useApiClient } from '@robes/api-client/react';
import type { Piece } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import {
  anchorName,
  type Source,
  type Sources,
  sourceBalance,
  styleSources,
  toggleSource,
} from '@robes/core/looks';
import { Icon } from '@robes/icons/web';
import { Image, useToast } from '@robes/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';
import { useAiConsentGate } from '@/components/consent/ai-consent';
import { PromptDock, PromptSheetFixed, StylingCard } from '@/components/looks/styling-card';
import { errorCopy } from '@/lib/error-copy';
import { pieceSources } from '@/lib/image';
import { handPieceStart } from '@/lib/piece-start';

const copy = wardrobe.piece;
const focus =
  'focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring';
const noop = () => undefined;

// What the box needs of the piece or the wish it styles.
export type StyleTarget = Pick<Piece, 'id' | 'label' | 'brand' | 'category' | 'image'>;

// Style a piece → draft look (handoff 24 Nov, design 3b): the sparkle in her piece's footer (the
// ink Style this piece on her own, the round white `StyleSparkle` on a wish) opens the draft
// look's own bar, the piece as a chip over the sources and her words. A send — her words, or
// none, when the piece is the request — starts one draft styled around the piece, its anchor, and
// opens the draft look following it. The bar's × or the scrim closes it, and nothing is made.
// `wish`: a wish she is thinking of buying (Annie, 24 Nov), styled with her wardrobe alone at first
// so she sees whether it is worth buying. The page holds whether it is open (`useStyleBox`).
// Native twin: features/wardrobe/PieceStyle.tsx.
export function PieceStyle({
  piece,
  wish = false,
  open,
  onClose,
}: {
  piece: StyleTarget;
  wish?: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const api = useApiClient();
  const router = useRouter();
  const toast = useToast();
  const { track } = useAnalytics().analytics;
  // A wish's box opens on her wardrobe, so it needs to know whether she owns anything.
  const summary = useApi('wardrobe.summary', undefined, { enabled: wish });
  const owned = wish ? (summary.data?.total ?? null) : 1;
  const [prompt, setPrompt] = useState('');
  const [chosen, setChosen] = useState<Sources | null>(null);
  const sources = chosen ?? styleSources(wish, owned ?? 1);
  const [busy, setBusy] = useState(false);
  const consent = useAiConsentGate();
  const close = () => {
    if (busy) return;
    onClose();
  };
  const send = async () => {
    if (busy) return;
    const words = prompt.trim() || copy.style.prompt(anchorName(piece.label, piece.brand));
    setBusy(true);
    const tracked = (ok: boolean) =>
      track('prompt_submitted', { surface: 'piece', intent: 'piece', scope: 'none', ok });
    try {
      const { jobId } = await api.call('looks.prompt', {
        input: {
          prompt: words,
          draft: true,
          ...(wish ? { anchorWishId: piece.id } : { anchorPieceId: piece.id }),
          balance: sourceBalance(sources),
        },
      });
      tracked(true);
      handPieceStart({ jobId, words, sources });
      onClose();
      setPrompt('');
      router.push(`/looks/draft/new?job=${jobId}&from=${piece.id}${wish ? '&back=wish' : ''}`);
    } catch (err) {
      tracked(false);
      toast({ message: errorCopy(err) });
    } finally {
      setBusy(false);
    }
  };
  if (!open) return null;
  return (
    <PromptSheetFixed onScrim={close}>
      <PromptDock
        state="bar"
        first
        line={null}
        working={busy}
        dot={false}
        expandable={false}
        onRestore={noop}
        onExpand={noop}
        onCollapse={noop}
      >
        <StylingCard
          lead={<PieceChip piece={piece} onClose={close} />}
          sources={sources}
          onSource={(which: Source) => setChosen(toggleSource(sources, which, owned ?? 1))}
          wardrobeEmpty={owned === 0}
          placeholder={copy.style.placeholder}
          value={prompt}
          onChange={setPrompt}
          onSend={() => consent.gate(() => void send(), 'look')}
          emptySend="send"
          busy={busy}
        />
      </PromptDock>
      {consent.ask}
    </PromptSheetFixed>
  );
}

// Whether a piece page's style box is open; opening it is counted.
export function useStyleBox() {
  const { track } = useAnalytics().analytics;
  const [open, setOpen] = useState(false);
  return {
    open,
    show: () => {
      track('piece_style_opened');
      setOpen(true);
    },
    close: () => setOpen(false),
  };
}

// The round white sparkle beside a piece page's ink button (ShopPiece and WishlistPiece
// artboards): 52 across on a hairline, lifted. Native twin: SparkleDisc in
// features/wardrobe/PieceFooter.tsx.
export function StyleSparkle({ onClick, busy = false }: { onClick: () => void; busy?: boolean }) {
  return (
    <button
      type="button"
      aria-label={copy.stylePiece}
      title={copy.stylePiece}
      aria-busy={busy}
      onClick={onClick}
      data-testid="piece-style"
      className={`flex size-[52px] shrink-0 items-center justify-center rounded-pill border-[0.5px] border-rule-mid bg-surface-raised text-ink shadow-float ${focus}`}
    >
      <Icon name="looks" size={20} />
    </button>
  );
}

// The piece the box is about (handoff §4.2): its picture, its name in the serif, "{Category} ·
// {Brand}", and × to close the box. Native twin: PieceChip in features/wardrobe/PieceStyle.tsx.
function PieceChip({ piece, onClose }: { piece: StyleTarget; onClose: () => void }) {
  const photo = pieceSources(piece.image);
  return (
    <div
      className="flex items-center gap-3 rounded-[14px] bg-surface p-1.5"
      data-testid="piece-chip"
    >
      <div className="w-10 shrink-0 overflow-hidden rounded-[7px]">
        {photo ? (
          <Image sizes="40px" alt="" aspect="4:5" {...photo} />
        ) : (
          <div className="aspect-[4/5] bg-surface-sunk" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-base text-ink">{piece.label}</p>
        <p className="truncate font-sans text-[11.5px] text-ink-muted">
          {copy.style.sub(piece.category, piece.brand)}
        </p>
      </div>
      <button
        type="button"
        aria-label={copy.style.close}
        title={copy.style.close}
        onClick={onClose}
        data-testid="piece-chip-close"
        className={`relative mr-1.5 flex size-[30px] shrink-0 items-center justify-center rounded-pill border border-rule-mid bg-surface-raised text-ink-muted after:absolute after:-inset-2 after:content-[''] hover:text-ink ${focus}`}
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}
