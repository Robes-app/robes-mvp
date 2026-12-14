'use client';

import { queryKeys, useApiClient, useApiMutation } from '@robes/api-client/react';
import type { Piece } from '@robes/contracts';
import {
  spinDone,
  TURN_IDLE,
  type TurnEvent,
  type TurnState,
  turnNext,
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
// the server behind (`turnNext`); the turned photograph is loaded before it stands in for the
// spun one, so it never shows sideways again on the way. `sizes` is the page's, so the one
// loaded is the one shown. Native twin: mobile/src/features/wardrobe/pieces.ts.
export function usePiecePhoto(id: string, sizes: string) {
  const api = useApiClient();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [turn, setTurn] = useState<TurnState>(TURN_IDLE);
  const turnRef = useRef<TurnState>(TURN_IDLE);
  const spunAt = useRef(0);
  const show = (piece: Piece) => {
    queryClient.setQueryData(queryKeys.call('wardrobe.get', { params: { id } }), piece);
    void invalidateWardrobe(queryClient);
  };
  const attach = useApiMutation('wardrobe.photo', {
    onSuccess: show,
    onError: (err) => toast({ message: errorCopy(err) }),
  });
  const turnMutation = useApiMutation('wardrobe.rotate', {
    onSuccess: async (piece) => {
      await Promise.all([preloadPieceImage(piece.image, sizes), spinDone(spunAt.current)]);
      show(piece);
      step('landed');
    },
    onError: (err) => {
      step('failed');
      toast({ message: errorCopy(err) });
    },
  });
  function step(event: TurnEvent) {
    const next = turnNext(turnRef.current, event);
    turnRef.current = next.state;
    setTurn(next.state);
    if (next.send) turnMutation.mutate({ params: { id }, input: { degrees: next.send } });
  }
  const change = async (file: File | undefined) => {
    if (!file) return;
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
    turn,
    // A new photograph on its way can't be turned, and one turning can't be replaced.
    busy,
    turning: turn.sent > 0,
  };
}
