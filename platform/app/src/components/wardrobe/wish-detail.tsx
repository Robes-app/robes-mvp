'use client';

import { queryKeys, useApi, useApiMutation } from '@robes/api-client/react';
import type { UpdateWishInput, Wish } from '@robes/contracts';
import { wardrobe as copy } from '@robes/copy';
import { shopName } from '@robes/core/wardrobe';
import { Button, ErrorText, Skeleton, Tabs, useToast } from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';
import { errorCopy } from '@/lib/error-copy';
import { opensStyled, styledOpened } from '@/lib/wish-style';
import { PieceToggle } from './piece-card';
import { type FieldInput, type PieceField, PieceFieldSheet } from './piece-field-sheet';
import { PieceFooter, pieceFooterRoom } from './piece-footer';
import { PieceHeader } from './piece-header';
import { PieceImage } from './piece-image';
import { PieceRow, RecordRows, type RecordTab, type RecordValues } from './piece-rows';
import { PieceStyle, StyleSparkle, useStyleBox } from './piece-style';
import { useRemoveWish } from './use-remove-wish';

const TABS = [copy.piece.tabs.piece, copy.piece.tabs.colour, copy.piece.tabs.wearing] as const;
type TabLabel = (typeof TABS)[number];
const TAB_OF: Record<TabLabel, RecordTab> = {
  [copy.piece.tabs.piece]: 'piece',
  [copy.piece.tabs.colour]: 'colour',
  [copy.piece.tabs.wearing]: 'wearing',
};

// A wish's record as the drawers read it: a wish has a note, no wears and no seasons yet.
export function wishValues(wish: Wish): RecordValues & { category: string } {
  return {
    label: wish.label,
    brand: wish.brand,
    notes: wish.note,
    category: wish.category,
    categoryL2: wish.categoryL2,
    categoryL3: wish.categoryL3,
    colourShade: wish.colourShade,
    colourExtra: wish.colourExtra,
    print: wish.print,
    material: wish.material,
    wearFor: [],
    size: wish.size,
    price: wish.price,
    currency: wish.currency,
    seasonBand: null,
    // The shop her link goes to when she named none (a piece Robes picked, filed with its link).
    sourceLabel: wish.sourceLabel ?? shopName(wish.sourceUrl),
  };
}

// What a drawer wrote, in the wish's own fields.
export function wishInput(input: FieldInput): UpdateWishInput {
  const {
    notes,
    seasons: _seasons,
    seasonBand: _band,
    wearFor: _wear,
    hero: _hero,
    heroPosition: _pos,
    ...rest
  } = input;
  return { ...rest, ...(notes !== undefined ? { note: notes } : {}) };
}

// A wish's page (Front Door canvas 3b, PRD rev 3 §7.3; WishlistPiece artboard, 2 Dec): the piece's
// anatomy — the bar with her name for it and the filled rose heart, the photograph edge to edge,
// PIECE · COLOUR · WEARING over the record's rows with Brand and Shop (the retailer) — and a
// sticky footer: the ink Save to wardrobe, which makes it hers at once and asks nothing, beside
// the sparkle that styles it with her wardrobe (PieceStyle). The heart lets the wish go, behind
// Undo, and goes back; there is no Delete piece on a wish. A wish carries no wears yet ("New"),
// and its In looks, Seasons and Wear it for are drawn but wait for their data (Annie, 9 Nov).
// Native twin: mobile/src/features/wardrobe/WishDetail.tsx.
export function WishDetail({ id }: { id: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [field, setField] = useState<PieceField | null>(null);
  const [tab, setTab] = useState<TabLabel>(TABS[0]);
  // Opened from a Shop piece's sparkle, its style box is already up, that once.
  const style = useStyleBox(opensStyled(id));
  useEffect(() => styledOpened(), []);
  const query = useApi('wishlist.get', { params: { id } });
  const { track } = useAnalytics().analytics;
  const update = useApiMutation('wishlist.update', {
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKeys.call('wishlist.get', { params: { id } }), saved);
      await queryClient.invalidateQueries({ queryKey: queryKeys.route('wishlist.list') });
    },
  });
  const promote = useApiMutation('wishlist.promote', {
    onSuccess: async (piece) => {
      toast({ message: copy.wishlist.toWardrobeToast });
      track('wish_saved_to_wardrobe', {});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.route('wishlist.list') }),
        queryClient.invalidateQueries({ queryKey: queryKeys.route('wardrobe.list') }),
        queryClient.invalidateQueries({ queryKey: queryKeys.route('wardrobe.summary') }),
      ]);
      router.replace(`/piece/${piece.id}`);
    },
    onError: (err) => toast({ message: errorCopy(err) }),
  });
  const remove = useRemoveWish();
  if (query.isError) return <ErrorText>{errorCopy(query.error)}</ErrorText>;
  const wish = query.data;
  if (!wish) {
    return (
      <div aria-busy className="mx-auto flex w-full max-w-xl flex-col gap-6">
        <Skeleton className="aspect-[4/5]" />
        <Skeleton shape="text" className="h-10 w-2/3" />
        <Skeleton className="h-28" />
      </div>
    );
  }
  const values = wishValues(wish);
  return (
    <div className={`mx-auto flex w-full max-w-xl flex-col ${pieceFooterRoom}`}>
      <PieceHeader
        title={wish.label}
        back="/wardrobe/wishlist"
        trailing={
          <PieceToggle
            icon="heart"
            place="bar"
            on
            label={copy.wishlist.unwish(wish.label)}
            onToggle={() => {
              remove.mutate({ params: { id: wish.id } });
              if (window.history.length > 1) router.back();
              else router.push('/wardrobe/wishlist');
            }}
            testId="wish-heart"
          />
        }
      />
      <article className="flex w-full flex-col" data-testid="wish-detail">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="relative -mx-5 overflow-hidden bg-surface-raised md:mx-0 md:rounded-soft md:border md:border-hairline">
            <PieceImage
              piece={wish}
              contain
              sizes="(min-width: 1024px) 560px, (min-width: 768px) 576px, 100vw"
              priority
            />
          </div>
          <Tabs items={TABS} value={tab} onChange={setTab} label={copy.piece.sections.piece} />
          <RecordRows
            values={values}
            onField={setField}
            only={TAB_OF[tab]}
            wish
            wearing={
              <>
                <PieceRow label={copy.piece.rows.worn} value={copy.card.new} />
                <PieceRow label={copy.piece.rows.inLooks} value={copy.piece.none} />
              </>
            }
          />
          {update.isError ? <ErrorText>{errorCopy(update.error)}</ErrorText> : null}
          {/* Her way to the shop stays on the wish (Annie, 2 Dec), with what Robes may earn. */}
          {wish.sourceUrl ? (
            <div className="flex flex-col gap-1.5">
              <a
                href={wish.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="no-referrer"
                onClick={() => track('shop_opened', { from: 'wish' })}
                data-testid="wish-shop-link"
                className="self-start font-sans text-ink-muted text-sm underline underline-offset-4 hover:text-ink focus-visible:outline-[1.5px] focus-visible:outline-focus-ring focus-visible:outline-offset-2"
              >
                {values.sourceLabel ? copy.shop.shopAt(values.sourceLabel) : copy.piece.openShop}
              </a>
              <p className="font-sans text-[10px] text-ink-faint leading-[1.4]">{copy.shop.note}</p>
            </div>
          ) : null}
        </div>
        <PieceFieldSheet
          piece={values}
          field={field}
          onClose={() => setField(null)}
          onSave={(input) => update.mutate({ params: { id: wish.id }, input: wishInput(input) })}
          saving={update.isPending}
        />
        {/* Style a piece on a wish (Annie, 24 Nov): see it with her wardrobe before buying it. */}
        <PieceStyle piece={wish} wish open={style.open} onClose={style.close} />
      </article>
      {/* The style box stands where the footer does, so the footer steps aside for it. */}
      {style.open ? null : (
        <PieceFooter beside={<StyleSparkle onClick={style.show} />}>
          <Button
            variant="primary"
            block
            loading={promote.isPending}
            onClick={() => promote.mutate({ params: { id: wish.id } })}
            data-testid="wish-to-wardrobe"
          >
            {copy.wishlist.toWardrobe}
          </Button>
        </PieceFooter>
      )}
    </div>
  );
}
