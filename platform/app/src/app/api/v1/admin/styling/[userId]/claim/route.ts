import { EmptyInput, StylistClaim, StylistUserParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { claim } from '@/server/stylist';

// Opens her set of three looks for the stylist (§5.1); her own claim again is the same set.
export const POST = route({
  auth: 'stylist',
  input: EmptyInput,
  params: StylistUserParams,
  output: StylistClaim,
  rateLimit: { key: 'stylist.claim', limit: 30, windowSeconds: 60 },
  handler: ({ user, params, req }) =>
    claim({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.userId),
});
