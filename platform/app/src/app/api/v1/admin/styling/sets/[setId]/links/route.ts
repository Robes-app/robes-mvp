import { StylistLinkInput, StylistLinkStarted, StylistSetParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { startLink } from '@/server/stylist';

// Add to wishlist by pasted link (Annie, 11 Dec): the page is read by the isolated fetcher as her
// own pasted link is (SEC-40), held where she never sees it, on her yes to photo reading.
export const POST = route({
  auth: 'stylist',
  flag: 'imports.link',
  input: StylistLinkInput,
  params: StylistSetParams,
  output: StylistLinkStarted,
  status: 202,
  rateLimit: { key: 'stylist.links.create', limit: 30, windowSeconds: 3600 },
  handler: ({ user, params, input, req }) =>
    startLink({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.setId, input),
});
