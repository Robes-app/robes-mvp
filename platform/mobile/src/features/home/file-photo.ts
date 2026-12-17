import { queryKeys, useApi, useApiClient } from '@robes/api-client/react';
import type { Piece } from '@robes/contracts';
import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isTerminal } from '@/features/looks/ideas';
import { PICKER_OPTIONS, type PickedPhoto, uploadPhoto } from '@/features/wardrobe/add-pieces';

const READ_REFRESH_MS = 1_500;

export type Filing =
  | { phase: 'idle' }
  | { phase: 'uploading' | 'reading'; preview: string; pieceId?: string; jobId?: string }
  | { phase: 'filed'; preview: string; piece: Piece }
  | { phase: 'none' | 'failed'; preview: string };

export type PhotoSource = 'camera' | 'library';

// One photo from the camera or the roll (JPEG from the picker, so HEIC never reaches the server).
// iOS asks for the camera once: 'denied' is a camera she had already refused, which the caller must
// say ("Photograph one" did nothing at all, launch review, 16 Dec). A no she gives iOS now is her
// answer and stands, as null.
export async function pickOne(
  source: PhotoSource,
): Promise<ImagePicker.ImagePickerAsset | 'denied' | null> {
  // The iOS photo picker needs no library permission; only the camera asks.
  if (source === 'camera') {
    const before = await ImagePicker.getCameraPermissionsAsync();
    if (!before.granted) {
      if (!before.canAskAgain) return 'denied';
      if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) return null;
    }
  }
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
      : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
  return result.canceled ? null : (result.assets[0] ?? null);
}

// One photograph filed quietly to her wardrobe (legacy _rbQuietFile): upload, the read as a job,
// then the filed piece.
export function usePhotoFiling(): {
  filing: Filing;
  file: (photo: PickedPhoto) => Promise<void>;
  reset: () => void;
} {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const [filing, setFiling] = useState<Filing>({ phase: 'idle' });
  // Each photograph is one attempt; a late answer for a photo she removed or replaced is dropped.
  const attempt = useRef(0);
  const settle = useCallback((n: number, next: Filing) => {
    if (n === attempt.current) setFiling(next);
  }, []);
  const jobId = filing.phase === 'reading' ? (filing.jobId ?? '') : '';
  const job = useApi(
    'jobs.get',
    { params: { id: jobId } },
    {
      enabled: Boolean(jobId),
      refetchInterval: (q) => (isTerminal(q.state.data) ? false : READ_REFRESH_MS),
    },
  );
  const done = Boolean(jobId) && (isTerminal(job.data) || job.isError);
  const noPiece = job.data?.output.noItemDetected === true;

  useEffect(() => {
    if (filing.phase !== 'reading' || !filing.pieceId || !done) return;
    const { preview, pieceId } = filing;
    const n = attempt.current;
    // A read that saw no piece files nothing: the placeholder is gone, so there is nothing to get.
    if (noPiece) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.route('wardrobe.list') });
      settle(n, { phase: 'none', preview });
      return;
    }
    void api
      .call('wardrobe.get', { params: { id: pieceId } })
      .then((piece) => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.route('wardrobe.list') });
        settle(
          n,
          piece.status === 'ready'
            ? { phase: 'filed', preview, piece }
            : { phase: 'failed', preview },
        );
      })
      .catch(() => settle(n, { phase: 'failed', preview }));
  }, [api, queryClient, filing, done, noPiece, settle]);

  const file = useCallback(
    async (photo: PickedPhoto) => {
      attempt.current += 1;
      const n = attempt.current;
      const preview = photo.uri;
      setFiling({ phase: 'uploading', preview });
      try {
        // Lifted on the phone as it uploads, so the piece can be cut out of its photo.
        const assetId = await uploadPhoto(api, photo, 'wardrobe', { lift: true });
        const batch = await api.call('wardrobe.batch', { input: { assetIds: [assetId] } });
        const piece = batch.pieces[0];
        const made = batch.jobs[0];
        if (!piece) throw new Error('no_piece');
        if (piece.status === 'ready' || !made) {
          settle(n, { phase: 'filed', preview, piece });
          return;
        }
        settle(n, { phase: 'reading', preview, pieceId: made.pieceId, jobId: made.jobId });
      } catch {
        settle(n, { phase: 'failed', preview });
      }
    },
    [api, settle],
  );
  const reset = useCallback(() => {
    attempt.current += 1;
    setFiling({ phase: 'idle' });
  }, []);
  return { filing, file, reset };
}
