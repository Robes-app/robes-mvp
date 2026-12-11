import { EmptyInput, StylistLinkParams, StylistLinkPiece } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { linkPiece } from '@/server/stylist';

// A pasted link's piece, as far as the read has got.
export const GET = route({
  auth: 'stylist',
  input: EmptyInput,
  params: StylistLinkParams,
  output: StylistLinkPiece,
  rateLimit: { key: 'stylist.links.get', limit: 120, windowSeconds: 60 },
  handler: ({ user, params, req }) =>
    linkPiece({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.setId, params.jobId),
});
