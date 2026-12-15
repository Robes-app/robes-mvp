import { SendStylistSetInput, StylistBench, StylistSetParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { send } from '@/server/stylist';

// Sends the looks ticked, one to three, into her Suggested (§5.5); the set stays open for more.
export const POST = route({
  auth: 'stylist',
  input: SendStylistSetInput,
  params: StylistSetParams,
  output: StylistBench,
  rateLimit: { key: 'stylist.send', limit: 10, windowSeconds: 60 },
  handler: ({ user, params, input, req }) =>
    send({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.setId, input),
});
