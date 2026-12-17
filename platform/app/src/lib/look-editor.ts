'use client';

import { queryKeys, useApiClient, useApiMutation } from '@robes/api-client/react';
import {
  askChanges,
  type Look,
  type LookAskResult,
  type Piece,
  pieceRow,
  rackFromLook,
  rackUpdate,
  swapForWish,
  type UpdateLookInput,
  type Wish,
  wishRow,
} from '@robes/contracts';
import { errors, lookbook, wardrobe } from '@robes/copy';
import {
  applyAsk,
  changedKeys,
  fileOnto,
  filesOnly,
  type RackRow,
  type RackState,
  refiles,
  withoutTrace,
} from '@robes/core/looks';
import { useToast } from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useAnalytics } from '@/components/analytics-provider';
import { isDraftsFull, useRefreshLooks as useInvalidateLooks } from './look-states';

// One look's rack while she works on it. A draft writes through on every change; a saved look
// edits in place until Update, and a suggestion until Save look, staying suggested as it is kept
// (design "Suggested looks", 23 Nov). The picture is drawn again only when she asks — Update the
// model, Save (plan 2026-11-03 D3) — through `redraw`: Robes' frame for a look it framed, else her
// model. `onChange` fires on every change to the rack, so the thread can count what the picture
// is behind.
// The pieces and wishes already on the rack, so the picker never offers one twice.
export const onRackIds = (rows: readonly RackRow[]): string[] =>
  rows.flatMap((r) =>
    r.pieceId ? [r.pieceId] : r.proposal?.wishlistItemId ? [r.proposal.wishlistItemId] : [],
  );

// What a swap puts in a row's place: one of her pieces, or a wish as a piece to find. Native
// twin: mobile/src/features/looks/look-editor.ts.
export type SwapIn = { piece: Piece } | { wish: Wish };

// `mayDraw`: whether her yes to Google Gemini allows a picture (App Store 5.1.2(i)); without it a
// change is kept and nothing is drawn.
export function useLookEditor(
  look: Look,
  opts: { onChange?: () => void; mayDraw?: () => boolean } = {},
) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const toast = useToast();
  const refresh = useInvalidateLooks();
  const { track } = useAnalytics().analytics;
  const onChange = useRef(opts.onChange);
  onChange.current = opts.onChange;
  const mayDraw = useRef(opts.mayDraw);
  mayDraw.current = opts.mayDraw;
  const live = look.status === 'draft';
  const [editing, setEditing] = useState(live);
  const [rack, setRack] = useState<RackState>(() => rackFromLook(look));
  const [dirty, setDirty] = useState(false);
  // The rack write in flight for a live look, so a picture asked for right after a change is
  // drawn on the rack as written (the drawer sends, then draws).
  const inFlight = useRef<Promise<unknown> | null>(null);
  // The rack as it stands now, for an Undo that fires after later renders.
  const current = useRef(rack);
  current.current = rack;
  // A fresh look from the server replaces the local rack unless she has unsaved edits.
  const [seen, setSeen] = useState(look.updatedAt);
  if (seen !== look.updatedAt && !dirty) {
    setSeen(look.updatedAt);
    setRack(rackFromLook(look));
  }
  // The look as last saved, for a filing written on a saved look while her own changes wait:
  // the newest of the server's copy and the last write's answer, so filings made one after
  // another each build on the last.
  const latest = useRef(look);
  if (look.updatedAt > latest.current.updatedAt) latest.current = look;
  const write = useApiMutation('looks.update', {
    onSuccess: (updated) => refresh(updated),
    onError: (err, args) => {
      if (!isDraftsFull(err)) {
        toast({ message: errors.internal });
        return;
      }
      // Editing a suggestion makes a sixth draft: ask before the oldest goes (legacy confirm).
      void api
        .call('looks.list', { input: { limit: 60, status: 'draft' } })
        .catch(() => null)
        .then((drafts) =>
          setFull({ input: args.input ?? {}, oldest: drafts?.items.at(-1)?.name ?? null }),
        );
    },
  });
  const [full, setFull] = useState<{
    input: z.input<typeof UpdateLookInput>;
    oldest: string | null;
  } | null>(null);

  // `drawn`: the picture already wears `next` (a found piece filed, Annie 26 Nov), so it is not
  // counted as a change the picture is behind on.
  const change = (next: RackState, drawn = false) => {
    setRack(next);
    if (!drawn) onChange.current?.();
    if (live) {
      inFlight.current = write
        .mutateAsync({ params: { id: look.id }, input: rackUpdate(next, { keepEdits: true }) })
        .catch(() => undefined);
    } else {
      setEditing(true);
      setDirty(true);
    }
  };

  // A swap is something she told Robes: it lands in her memory (style memory slice B). What comes
  // in is one of her pieces or, from the picker's WISHLIST tab, a wish as a piece to find.
  const swapped = (key: string, into: SwapIn): RackState => {
    const piece = 'piece' in into ? into.piece : into.wish;
    const out = rack.rows.find((r) => r.key === key);
    if (out) {
      void api
        .call('me.memory.record', {
          input: {
            kind: 'swap',
            pieceOut: out.name.slice(0, 120),
            pieceIn: piece.label.slice(0, 120),
            category: piece.category,
            surface: look.status,
            lookId: look.id,
          },
        })
        .catch(() => undefined);
    }
    if ('wish' in into) return swapForWish(rack, key, into.wish);
    return applyAsk(rack, {
      swaps: [
        {
          key,
          to: {
            pieceId: piece.id,
            name: piece.label,
            category: piece.category,
            categoryL2: into.piece.categoryL2,
            brand: into.piece.brand,
          },
        },
      ],
      back: [],
      styled: [],
    });
  };

  return {
    // Five drafts wait: the page asks; letGo retries with the oldest let go, keep undoes the edit.
    full,
    letGo: () => {
      if (!full) return;
      setFull(null);
      write.mutate({ params: { id: look.id }, input: { ...full.input, letGoOldest: true } });
    },
    keep: () => {
      setFull(null);
      setRack(rackFromLook(look));
    },
    rack,
    editing,
    dirty,
    saving: write.isPending,
    changed: changedKeys(rack).length > 0,
    startEditing: () => setEditing(true),
    rename: (name: string) => write.mutate({ params: { id: look.id }, input: { name } }),
    // The picture drawn again for the rack as it stands: Robes' frame, else her model. Resolves
    // once the job is started; the look then reads pending until it lands.
    // `note`: her note about the picture (D21; from the prompt, look-ask v5), kept on the look for every later redraw; the
    // pieces never change for it.
    // True when a picture is now being drawn; false when the one shown already wears this rack.
    // `fresh`: drawn again even if the picture already wears this rack (Not styled right).
    redraw: async (note?: string, opts: { fresh?: boolean } = {}): Promise<boolean> => {
      await inFlight.current;
      if (mayDraw.current?.() === false) return false;
      const input = {
        ...(note === undefined ? {} : { note }),
        ...(opts.fresh ? { fresh: true } : {}),
      };
      // A look Robes framed redraws its frame, until she dresses it on her model (`shot`): from
      // then on the picture in front is hers, and only it is redrawn (Annie, 1 Dec). A draft is
      // always drawn on her model, as Dress your model draws it: one picture, right the first
      // time, and no Dress your model once it is saved (Annie, 2 Dec).
      const { status } =
        look.status !== 'draft' && (look.frame || (look.setId && !look.shot))
          ? await api.call('looks.frame', { params: { id: look.id }, input })
          : await api.call('looks.renderOnModel', { params: { id: look.id }, input });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.call('looks.get', { params: { id: look.id } }),
      });
      return status === 'queued' || status === 'running';
    },
    // Dress your model on a look Robes framed (Annie, 1 Dec): drawn on her, Robes' shot kept.
    dressOnHer: async (): Promise<void> => {
      await inFlight.current;
      await api.call('looks.renderOnModel', { params: { id: look.id }, input: {} });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.call('looks.get', { params: { id: look.id } }),
      });
    },
    answer: (result: LookAskResult) => {
      if (askChanges(result)) change(applyAsk(rack, result));
    },
    // A swap lands at once behind a flashed Undo that puts the rack back (beta's swap pill). A draft
    // writes the rack back (its rack is re-read from the server after each write); a saved look
    // being edited goes back to how it stood, unsaved changes and all, unless she has changed it
    // again since (L5, L10).
    swap: (key: string, into: SwapIn) => {
      const piece = 'piece' in into ? into.piece : into.wish;
      const before = rack;
      const wasDirty = dirty;
      // A swap by her hand leaves no trace on the card (Annie, 1 Dec: "if it's swapped, it's
      // swapped"); only Robes' swaps from the prompt carry Swapped in for · Undo.
      const next = withoutTrace(rack, swapped(key, into), key);
      track('piece_swapped', { surface: look.status, cat: piece.category });
      change(next);
      toast({
        message: lookbook.swap.swapped(piece.label),
        flash: true,
        action: {
          label: wardrobe.undo,
          onAction: () => {
            if (live) {
              change(before);
              return;
            }
            if (current.current !== next) return;
            setRack(before);
            setDirty(wasDirty);
          },
        },
      });
    },
    // The rows of a look from her photograph (Capture PRD 1c.6): found rows land, one files as her
    // piece, one leaves or comes back. The rack reducer in @robes/core/looks decides the rows.
    setRows: (rows: RackRow[]) => {
      const keys = new Set(rows.map((r) => r.key));
      const edits = Object.fromEntries(Object.entries(rack.edits).filter(([k]) => keys.has(k)));
      const before = current.current.rows;
      const next = { ...rack, rows, edits };
      if (!live && refiles(before, rows)) {
        // A found piece filed on a saved look, or the filing undone, is written at once and keeps
        // the picture current: it never waits for Update look (Liberty, 17 Dec). Changes of hers
        // that wait still wait; only the filing is written, onto the rack as saved.
        setRack(next);
        inFlight.current = Promise.resolve(inFlight.current)
          .then(async () => {
            const kept = rackFromLook(latest.current);
            const updated = await write.mutateAsync({
              params: { id: look.id },
              input: {
                ...rackUpdate(
                  { ...kept, rows: fileOnto(kept.rows, before, rows) },
                  { keepEdits: false },
                ),
                ...(look.status === 'suggested' ? { keepSuggested: true } : {}),
              },
            });
            if (updated.updatedAt > latest.current.updatedAt) latest.current = updated;
          })
          .catch(() => undefined);
        return;
      }
      change(next, filesOnly(before, rows));
    },
    // The pieces Find the pieces read from her photograph (D1, Annie 26 Nov): they join the rack
    // and are written at once, on a saved look too, so her model can be drawn wearing them. A
    // saved look's own waiting changes are not written with them: they still wait for Update look.
    addFound: (found: RackRow[]) => {
      if (live) {
        change({ ...current.current, rows: [...current.current.rows, ...found] });
        return;
      }
      const kept = rackFromLook(look);
      setRack((r) => ({ ...r, rows: [...r.rows, ...found] }));
      inFlight.current = write
        .mutateAsync({
          params: { id: look.id },
          input: {
            ...rackUpdate({ ...kept, rows: [...kept.rows, ...found] }, { keepEdits: false }),
            ...(look.status === 'suggested' ? { keepSuggested: true } : {}),
          },
        })
        .catch(() => undefined);
    },
    // Everything she picked at once lands as ONE change: one write, one picture. Added one by
    // one, each add rebuilt the rack she opened the picker on and the last pick replaced the
    // others (21 Nov: three pieces picked, one on the look). A wish from the WISHLIST tab (PRD
    // rev 3 §4.6), or a Shop piece filed at its tick (Shop tab design, 2 Dec), is a proposal row
    // already hers to find, so Save files nothing twice.
    addAll: (pieces: readonly Piece[], wishes: readonly Wish[] = []) => {
      const rows = [...rack.rows];
      for (const piece of pieces) {
        if (rows.some((r) => r.pieceId === piece.id)) continue;
        track('look_piece_added', { surface: look.status, cat: piece.category });
        rows.push(pieceRow(piece, null));
      }
      for (const wish of wishes) {
        if (rows.some((r) => r.proposal?.wishlistItemId === wish.id)) continue;
        track('look_piece_added', { surface: look.status, cat: wish.category });
        rows.push(wishRow(wish));
      }
      if (rows.length !== rack.rows.length) change({ ...rack, rows });
    },
    // Undo on a row Robes swapped (Annie, 1 Dec, the swapped card): the piece it replaced goes
    // back in its place, at once and with no toast.
    undoSwap: (key: string) => {
      if (!rack.edits[key]?.was) return;
      change(applyAsk(rack, { swaps: [], back: [key], styled: [] }));
    },
    // A × (a swipe on the phone) takes the piece off this look only, behind Undo in the toast
    // (Edit look redesign, D5): Undo puts the rack back as it stood, unless she has changed it
    // again since. Native twin: look-editor.ts.
    remove: (key: string) => {
      track('look_piece_removed', { surface: look.status });
      const before = rack;
      const wasDirty = dirty;
      const { [key]: _gone, ...edits } = rack.edits;
      const next = { ...rack, rows: rack.rows.filter((r) => r.key !== key), edits };
      change(next);
      toast({
        message: lookbook.rack.removed,
        flash: true,
        action: {
          label: wardrobe.undo,
          onAction: () => {
            if (current.current !== next) return;
            if (live) {
              change(before);
              return;
            }
            setRack(before);
            setDirty(wasDirty);
          },
        },
      });
    },
    // ♡ a proposal: it joins her wishlist and the row reads Wishlist.
    wish: (key: string) => {
      const row = rack.rows.find((r) => r.key === key);
      if (!row?.proposal || row.proposal.wishlisted) return;
      const mark = (r: RackState, wishId: string): RackState => ({
        ...r,
        rows: r.rows.map((x) =>
          x.key === key && x.proposal
            ? { ...x, proposal: { ...x.proposal, wishlisted: true, wishlistItemId: wishId } }
            : x,
        ),
      });
      // A piece the look already holds is filed on the server as Save files it — its photo,
      // price and shop link — and marked there at once, so the rack waits on nothing and Save
      // never files it twice. Only a row she has not kept yet (a change waiting for Update look)
      // is filed from what the rack knows.
      if (look.proposals.some((p) => p.key === key)) {
        void api
          .call('looks.proposals.wish', { params: { id: look.id, key }, input: {} })
          .then((updated) => {
            const wishId = updated.proposals.find((p) => p.key === key)?.wishlistItemId;
            if (wishId) setRack(mark(current.current, wishId));
            refresh(updated);
          })
          .catch(() => toast({ message: errors.internal }));
        return;
      }
      const p = row.proposal;
      void api
        .call('wishlist.create', {
          input: {
            label: p.name,
            ...(p.brand ? { brand: p.brand } : {}),
            ...(p.color ? { color: p.color } : {}),
            ...(p.retailerHint ? { sourceLabel: p.retailerHint } : {}),
          },
        })
        .then((wish) => change(mark(rack, wish.id)))
        .catch(() => toast({ message: errors.internal }));
    },
    // Saved look: Update commits the rack (working notes drop); Done/Discard leaves it as it was.
    // `quiet`: kept on Robes' own account after a prompt change, so no toast says so.
    update: (quiet = false): Promise<boolean> =>
      write
        .mutateAsync({
          params: { id: look.id },
          input: {
            ...rackUpdate(rack, { keepEdits: false }),
            ...(look.status === 'suggested' ? { keepSuggested: true } : {}),
          },
        })
        .then((updated) => {
          track('look_updated', { pieces: updated.pieces.length });
          setDirty(false);
          setEditing(false);
          if (!quiet) toast({ message: lookbook.updated, duration: 2600 });
          return true;
        })
        .catch(() => false),
    discard: () => {
      setRack(rackFromLook(look));
      setDirty(false);
      setEditing(false);
    },
  };
}
