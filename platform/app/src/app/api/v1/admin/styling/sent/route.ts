import { EmptyInput, StylistSent } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { sentSets } from '@/server/stylist';

// The sets sent, newest first, to revisit (Annie, 11 Dec).
export const GET = route({
  auth: 'stylist',
  input: EmptyInput,
  output: StylistSent,
  rateLimit: { key: 'stylist.sent', limit: 60, windowSeconds: 60 },
  handler: ({ user, req }) => sentSets({ admin: verifiedUserId(user.id), ip: clientIp(req) }),
});
