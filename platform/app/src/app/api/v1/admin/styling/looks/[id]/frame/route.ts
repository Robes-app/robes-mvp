import { EmptyInput, StylistFrameOutput, StylistLookParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { drawLook } from '@/server/stylist';

// "Draw on her" (§5.4): a paid image call, so held to a few a minute per stylist.
export const POST = route({
  auth: 'stylist',
  input: EmptyInput,
  params: StylistLookParams,
  output: StylistFrameOutput,
  rateLimit: { key: 'stylist.frame', limit: 10, windowSeconds: 60 },
  handler: ({ user, params, req }) =>
    drawLook({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.id),
});
