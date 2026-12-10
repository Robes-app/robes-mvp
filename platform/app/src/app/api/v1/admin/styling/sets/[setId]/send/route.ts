import { EmptyInput, StylistBench, StylistSetParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { send } from '@/server/stylist';

// Sends the set's three looks into her Suggested (§5.5). Once per account.
export const POST = route({
  auth: 'stylist',
  input: EmptyInput,
  params: StylistSetParams,
  output: StylistBench,
  rateLimit: { key: 'stylist.send', limit: 10, windowSeconds: 60 },
  handler: ({ user, params, req }) =>
    send({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.setId),
});
