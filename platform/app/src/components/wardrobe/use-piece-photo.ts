'use client';

import { queryKeys, useApiClient, useApiMutation } from '@robes/api-client/react';
import type { Piece } from '@robes/contracts';
import {
  spinDone,
  TURN_IDLE,
  type TurnEvent,
  type TurnState,
  turnLanded,
  turnNext,
  turnShown,
} from '@robes/core/wardrobe';
import { useToast } from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { errorCopy } from '@/lib/error-copy';
import { preloadPieceImage } from '@/lib/image';
import { uploadPhoto } from '@/lib/upload';
import { invalidateWardrobe } from '@/lib/wardrobe';

// Replace photo (legacy __rbPiecePhotoPick): the same upload door as the look's photograph, then
// `wardrobe.photo` puts it on the piece. Rotate spins her photograph at the tap and turns it on
// the server behind (`turnNext`): RenditionFn renders the turned photograph and the piece takes
// it (`turnLanded`), which is loaded before it stands in for the spun one, so it never shows
// sideways again on the way. `sizes` is the page's, so the one
// loaded is the one shown. Native twin: mobile/src/features/wardrobe/pieces.ts.
export function usePiecePhoto(id: string, sizes: string) {
  const api = useApiClient();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [turn, setTurn] = useState<TurnState>(TURN_IDLE);
  const turnRef = useRef<TurnState>(TURN_IDLE);
  const spunAt = useRef(0);
  // A photo she replaced mid-turn lets the turn go: answers for a turn sent before then are
  // dropped (`epoch`), and the turn waits only while the piece still shows the photo it turned.
  const epoch = useRef(0);
  const sentEpoch = useRef(0);
  const turnedFrom = useRef<string | null>(null);
  const show = (piece: Piece) => {
    queryClient.setQueryData(queryKeys.call('wardrobe.get', { params: { id } }), piece);
    void invalidateWardrobe(queryClient);
  };
  const attach = useApiMutation('wardrobe.photo', {
    onSuccess: show,
    onError: (err) => toast({ message: errorCopy(err) }),
  });
  // The turned photograph on its way: RenditionFn turns it, and the piece takes it when ready.
  const [awaiting, setAwaiting] = useState<string | null>(null);
  const failTurn = (err: unknown) => {
    setAwaiting(null);
    step('failed');
    toast({ message: errorCopy(err) });
  };
  const turnMutation = useApiMutation('wardrobe.rotate', {
    onSuccess: async ({ assetId }) => {
      if (sentEpoch.current !== epoch.current) return;
      setAwaiting(assetId);
      const read = () => api.call('wardrobe.get', { params: { id } });
      const piece = await turnLanded(read, assetId, turnedFrom.current);
      if (sentEpoch.current !== epoch.current) return;
      if (piece === 'moved') {
        setAwaiting(null);
        return step('dropped');
      }
      if (!piece) return failTurn(new Error('turn_timeout'));
      await Promise.all([preloadPieceImage(piece.image, sizes), spinDone(spunAt.current)]);
      if (sentEpoch.current !== epoch.current) return;
      show(piece);
      setAwaiting(null);
      step('landed');
    },
    onError: (err) => {
      if (sentEpoch.current === epoch.current) failTurn(err);
    },
  });
  function step(event: TurnEvent) {
    const next = turnNext(turnRef.current, event);
    turnRef.current = next.state;
    setTurn(next.state);
    if (next.send) {
      sentEpoch.current = epoch.current;
      turnedFrom.current =
        queryClient.getQueryData<Piece>(queryKeys.call('wardrobe.get', { params: { id } }))?.image
          ?.assetId ?? null;
      turnMutation.mutate({ params: { id }, input: { degrees: next.send } });
    }
  }
  const change = async (file: File | undefined) => {
    if (!file) return;
    // A new photograph replaces the one turning: the turn is let go of, with no word.
    if (turnRef.current.sent > 0) {
      epoch.current += 1;
      setAwaiting(null);
      step('dropped');
    }
    setUploading(true);
    try {
      const asset = await uploadPhoto(api, file, 'wardrobe');
      attach.mutate({ params: { id }, input: { assetId: asset.id } });
    } catch (err) {
      toast({ message: errorCopy(err) });
    } finally {
      setUploading(false);
    }
  };
  const busy = uploading || attach.isPending;
  return {
    change,
    rotate: () => {
      spunAt.current = Date.now();
      step('tap');
    },
    // The turn to draw over the photograph the page shows (`turnShown`).
    turnFor: (shownAssetId: string | null | undefined) => turnShown(turn, shownAssetId, awaiting),
    // A new photograph on its way can't be turned; one turning can be replaced at any time.
    busy,
    turning: turn.sent > 0,
  };
}
