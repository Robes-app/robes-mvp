import { isDestination } from '@robes/core/add-flow';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FoundReview } from '@/components/wardrobe/add/found-review';
import { Review } from '@/components/wardrobe/add/review';

// A piece found in a look's photo, by ids only (Edit look redesign 03b): never its photo's address.
const Found = z.object({
  readId: z.uuid(),
  index: z.number().int().min(0),
  key: z.string().min(1).max(40),
  lookId: z.uuid(),
});

// Review for a link (photos are reviewed on the Add pieces page, where they were taken): the
// Inbox entry the page read, one piece at a time, before anything files. Or Review piece on one
// piece found in a look's photo, filed to her wishlist.
export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string; link?: string; found?: string }>;
}) {
  const { to, link, found } = await searchParams;
  if (found) {
    let raw: unknown = null;
    try {
      raw = JSON.parse(found);
    } catch {}
    const piece = Found.safeParse(raw);
    if (!piece.success) notFound();
    return <FoundReview found={piece.data} />;
  }
  const entry = z.uuid().safeParse(link);
  if (!entry.success) notFound();
  const dest = isDestination(to) ? to : 'wardrobe';
  return (
    // Review carries its own × (no back pill above its title).
    <Review to={dest} link={entry.data} />
  );
}
