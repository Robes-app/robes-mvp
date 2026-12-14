import {
  queryKeys,
  useApiAll,
  useApiClient,
  useApiMutation,
  useUndoableMutation,
} from '@robes/api-client/react';
import type { ListPiecesInput, Piece, PiecePage } from '@robes/contracts';
import { wardrobe as copy, errors } from '@robes/copy';
import {
  spinDone,
  TURN_IDLE,
  type TurnEvent,
  type TurnState,
  turnLanded,
  turnNext,
  turnShown,
} from '@robes/core/wardrobe';
import { useToast } from '@robes/ui-native';
import { type InfiniteData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Image as ExpoImage } from 'expo-image';
import { useRef, useState } from 'react';
import { pieceDetailUri } from '@/lib/images';
import { type PickedPhoto, uploadPhoto } from './add-pieces';

const PAGE = 40;
// The API's largest page: the fewest calls to read the whole wardrobe.
const ALL_PAGE = 100;
// While Robes is reading new photos the list refreshes until every piece has filled in.
export const READING_REFRESH_MS = 2000;

export const piecesKey = [...queryKeys.route('wardrobe.list'), 'infinite'] as const;

export type PieceFilters = Omit<ListPiecesInput, 'limit' | 'cursor'>;

export function usePieces(filters: PieceFilters = {}) {
  const api = useApiClient();
  const query = useInfiniteQuery({
    queryKey: [...piecesKey, filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api.call('wardrobe.list', {
        input: { limit: PAGE, ...filters, ...(pageParam ? { cursor: pageParam } : {}) },
        signal,
      }),
    getNextPageParam: (last: PiecePage) => last.nextCursor ?? undefined,
    // A filter change is a new query: the last page stands while the next loads, so the grid
    // and the filter sheet over it never blink (Front Door PRD rev 3 §2.5, filters apply live).
    placeholderData: (prev) => prev,
    refetchInterval: (q) =>
      q.state.data?.pages.some((p) => p.items.some((i) => i.status === 'reading'))
        ? READING_REFRESH_MS
        : false,
  });
  const pieces: Piece[] = query.data?.pages.flatMap((p) => p.items) ?? [];
  return { ...query, pieces, total: query.data?.pages[0]?.total ?? null };
}

// Every piece she owns, for a picker, a match or a count: never the first page alone (TestFlight,
// 16 Nov: a wardrobe of 133 offered 7 of 17 accessories). The grid pages with usePieces instead.
export function useAllPieces(opts: { enabled?: boolean } = {}) {
  const query = useApiAll(
    'wardrobe.list',
    { input: { limit: ALL_PAGE } },
    {
      ...(opts.enabled === undefined ? {} : { enabled: opts.enabled }),
      refetchInterval: (q) =>
        q.state.data?.items.some((i) => i.status === 'reading') ? READING_REFRESH_MS : false,
    },
  );
  return { ...query, pieces: query.data?.items ?? [] };
}

function withoutPiece(old: unknown, id: string): unknown {
  const data = old as InfiniteData<PiecePage> | undefined;
  if (!data?.pages) return old;
  return {
    ...data,
    pages: data.pages.map((p) => {
      const items = p.items.filter((i) => i.id !== id);
      const removed = data.pages.some((q) => q.items.some((i) => i.id === id));
      return { ...p, items, total: removed ? Math.max(0, p.total - 1) : p.total };
    }),
  };
}

function withPiece(old: unknown, id: string, patch: Partial<Piece>): unknown {
  const data = old as InfiniteData<PiecePage> | undefined;
  if (!data?.pages) return old;
  return {
    ...data,
    pages: data.pages.map((p) => ({
      ...p,
      items: p.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    })),
  };
}

// The star: fills at once; the server picks the Hero Rack place (409 when all ten are taken).
export function useStarPiece() {
  const toast = useToast();
  const queryClient = useQueryClient();
  // The grid and the piece page share this star, so both caches settle (the web twin is
  // app/src/components/wardrobe/use-star-piece.ts).
  const settle = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.route('wardrobe.list') });
    void queryClient.invalidateQueries({ queryKey: queryKeys.route('wardrobe.get') });
  };
  const star = useApiMutation('wardrobe.update', {
    onSuccess: (piece) => {
      toast.show({ message: piece.heroPosition ? copy.card.starred : copy.card.unstarred });
      settle();
    },
    onError: (err) => {
      toast.show({ message: err.code === 'conflict' ? copy.card.heroFull : errors.internal });
      settle();
    },
  });
  return (piece: Piece) => {
    const on = piece.heroPosition === null;
    queryClient.setQueriesData({ queryKey: piecesKey }, (old: unknown) =>
      withPiece(old, piece.id, { heroPosition: on ? 10 : null }),
    );
    queryClient.setQueryData(queryKeys.call('wardrobe.get', { params: { id: piece.id } }), {
      ...piece,
      heroPosition: on ? 10 : null,
    });
    star.mutate({ params: { id: piece.id }, input: { hero: on } });
  };
}

// Replace photo (legacy __rbPiecePhotoPick): the same upload door as the look's photograph, then
// `wardrobe.photo` puts it on the piece. What she picked shows until the renditions land. Rotate
// spins her photograph at the tap and turns it on the server behind (`turnNext`): RenditionFn
// renders the turned photograph and the piece takes it (`turnLanded`), which is loaded before it
// stands in for the spun one, so it never shows sideways again on
// the way. Web twin: app/src/components/wardrobe/use-piece-photo.ts.
export function usePiecePhoto(id: string) {
  const api = useApiClient();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [turn, setTurn] = useState<TurnState>(TURN_IDLE);
  const turnRef = useRef<TurnState>(TURN_IDLE);
  const spunAt = useRef(0);
  const show = (piece: Piece) => {
    queryClient.setQueryData(queryKeys.call('wardrobe.get', { params: { id } }), piece);
    void queryClient.invalidateQueries({ queryKey: queryKeys.route('wardrobe.list') });
  };
  const attach = useApiMutation('wardrobe.photo', {
    onSuccess: show,
    onError: () => {
      setPreview(null);
      toast.show({ message: errors.internal });
    },
  });
  // The turned photograph on its way: RenditionFn turns it, and the piece takes it when ready.
  const [awaiting, setAwaiting] = useState<string | null>(null);
  const failTurn = () => {
    setAwaiting(null);
    step('failed');
    toast.show({ message: errors.internal });
  };
  const turnMutation = useApiMutation('wardrobe.rotate', {
    onSuccess: async ({ assetId }) => {
      setAwaiting(assetId);
      const piece = await turnLanded(() => api.call('wardrobe.get', { params: { id } }), assetId);
      if (!piece) return failTurn();
      const uri = pieceDetailUri(piece.image);
      await Promise.all([
        // A picture that will not load here loads as it would have.
        uri ? ExpoImage.prefetch(uri).catch(() => false) : null,
        spinDone(spunAt.current),
      ]);
      show(piece);
      setAwaiting(null);
      step('landed');
    },
    onError: failTurn,
  });
  function step(event: TurnEvent) {
    const next = turnNext(turnRef.current, event);
    turnRef.current = next.state;
    setTurn(next.state);
    if (next.send) turnMutation.mutate({ params: { id }, input: { degrees: next.send } });
  }
  // The photograph from the piece camera; true once it is uploaded and on its way to the piece.
  const use = async (picked: PickedPhoto): Promise<boolean> => {
    setUploading(true);
    try {
      const assetId = await uploadPhoto(api, picked);
      setPreview(picked.uri);
      attach.mutate({ params: { id }, input: { assetId } });
      return true;
    } catch {
      return false;
    } finally {
      setUploading(false);
    }
  };
  return {
    use,
    preview,
    rotate: () => {
      spunAt.current = Date.now();
      step('tap');
    },
    // The turn to draw over the photograph the page shows (`turnShown`).
    turnFor: (shownAssetId: string | null | undefined) => turnShown(turn, shownAssetId, awaiting),
    // A new photograph on its way can't be turned, and one turning can't be replaced.
    busy: uploading || attach.isPending,
    turning: turn.sent > 0,
  };
}

// Soft delete that disappears at once and offers Undo for ≥6 s (UX-13/15).
export function useDeletePiece(onDeleted?: () => void) {
  const api = useApiClient();
  const toast = useToast();
  return useUndoableMutation('wardrobe.delete', {
    optimistic: ({ params }) => [
      { queryKey: piecesKey, update: (old) => withoutPiece(old, params.id) },
    ],
    invalidate: () => [
      queryKeys.route('wardrobe.list'),
      queryKeys.route('wardrobe.get'),
      queryKeys.route('wardrobe.summary'),
    ],
    onSuccess: () => onDeleted?.(),
    onError: () => toast.show({ message: copy.deleteFailed }),
    undo: {
      onAvailable: (handle) =>
        toast.show({
          message: copy.deleted,
          action: { label: copy.undo, onPress: () => void handle.undo() },
        }),
      compensate: ({ params }) => api.call('wardrobe.restore', { params }),
    },
  });
}
