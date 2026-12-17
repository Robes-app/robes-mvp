import { EmptyInput, StylistStyle, StylistUserParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { style } from '@/server/stylist';

// Her style, read-only (§5.3): inspiration, looks she kept, her diary, her verdicts, her DNA.
export const GET = route({
  auth: 'stylist',
  input: EmptyInput,
  params: StylistUserParams,
  output: StylistStyle,
  rateLimit: { key: 'stylist.style', limit: 60, windowSeconds: 60 },
  handler: ({ user, params, req }) =>
    style({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.userId),
});
