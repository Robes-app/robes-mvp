import { EmptyInput, Ok, StylistSetParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { abandon } from '@/server/stylist';

// Stands an open set down; the account can be claimed again (§6).
export const POST = route({
  auth: 'stylist',
  input: EmptyInput,
  params: StylistSetParams,
  output: Ok,
  rateLimit: { key: 'stylist.abandon', limit: 30, windowSeconds: 60 },
  handler: ({ user, params, req }) =>
    abandon({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.setId),
});
