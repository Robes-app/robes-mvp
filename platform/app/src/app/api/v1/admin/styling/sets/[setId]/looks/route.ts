import { EmptyInput, StylistBench, StylistSetParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { addLook } from '@/server/stylist';

// Adds a look to an open set, to keep styling her after a send (Annie, 15 Dec 2026). 409 at thirty.
export const POST = route({
  auth: 'stylist',
  input: EmptyInput,
  params: StylistSetParams,
  output: StylistBench,
  rateLimit: { key: 'stylist.look.add', limit: 30, windowSeconds: 60 },
  handler: ({ user, params, req }) =>
    addLook({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.setId),
});
