import { useApi } from '@robes/api-client/react';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StackScreen } from '@/components/StackScreen';
import {
  destinationOf,
  parseFound,
  parseShots,
  type ReviewShot,
} from '@/features/wardrobe/add/flow';
import { Review } from '@/features/wardrobe/add/Review';
import { renditionUri } from '@/lib/images';
import { localPhoto } from '@/lib/local-photos';

// Review: where every way in lands (design "Add Piece — Handoff"; Capture PRD 3c).
export default function ReviewRoute() {
  const params = useLocalSearchParams<{
    to?: string;
    from?: string;
    shots?: string;
    link?: string;
    found?: string;
  }>();
  // Read once: the session owns its photos from here.
  const [shots] = useState(() => parseShots(params.shots));
  const [found] = useState(() => parseFound(params.found));
  const from = params.from === 'camera' || params.from === 'roll' ? params.from : null;
  return (
    // Bare: Review draws its own header and way back (Capture PRD 3c.3).
    <StackScreen bare back={false}>
      {found ? (
        <FoundReview found={found} />
      ) : (
        <Review
          to={destinationOf(params.to)}
          from={from}
          shots={shots}
          link={typeof params.link === 'string' ? params.link : null}
        />
      )}
    </StackScreen>
  );
}

// A piece found in a look's photo (Edit look redesign 03b): its photo is the look's, from the
// file on her phone while it still holds it, else the look's own rendition. Review opens once the
// look is in hand (it is, from the look she came from), with the read already made.
function FoundReview({ found }: { found: NonNullable<ReturnType<typeof parseFound>> }) {
  const look = useApi('looks.get', { params: { id: found.lookId } });
  const photo = look.data?.photo;
  const uri = photo ? (localPhoto(photo.assetId) ?? renditionUri(photo, 1200)) : null;
  if (!photo || !uri) return null;
  const shot: ReviewShot = {
    uri,
    width: photo.width ?? 1,
    height: photo.height ?? 1,
    jobId: found.readId,
  };
  return (
    <Review
      to="wishlist"
      from={null}
      shots={[shot]}
      link={null}
      found={{ readId: found.readId, index: found.index, key: found.key }}
    />
  );
}
