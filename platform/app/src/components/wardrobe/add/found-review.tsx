'use client';

import { useApi } from '@robes/api-client/react';
import type { SessionShot, ShotSession } from '@/lib/add-flow';
import { imageSources } from '@/lib/image';
import { localPreview } from '@/lib/local-previews';
import { Review } from './review';

// A piece found in a look's photo (Edit look redesign 03b, 1 Dec): Review piece on it, with the
// read already made and the look's own photo to cut its crop from (the file in this browser while
// it still holds it). Native twin: mobile/src/app/wardrobe/review.tsx FoundReview.
export function FoundReview({
  found,
}: {
  found: { readId: string; index: number; key: string; lookId: string };
}) {
  const look = useApi('looks.get', { params: { id: found.lookId } });
  const job = useApi('jobs.get', { params: { id: found.readId } });
  const photo = look.data?.photo;
  const url = photo
    ? (localPreview(photo.assetId) ?? imageSources(photo.renditions)?.src ?? null)
    : null;
  if (!photo || !url || !job.data) return null;
  const shot: SessionShot = {
    key: 'found',
    url,
    width: photo.width ?? 1,
    height: photo.height ?? 1,
    jobId: found.readId,
  };
  const session: ShotSession = {
    shots: [shot],
    jobs: new Map([[found.readId, job.data]]),
    add: async () => {},
    reset: () => {},
    reading: false,
    found: 1,
  };
  return (
    <Review
      to="wishlist"
      session={session}
      found={{ readId: found.readId, index: found.index, key: found.key }}
    />
  );
}
