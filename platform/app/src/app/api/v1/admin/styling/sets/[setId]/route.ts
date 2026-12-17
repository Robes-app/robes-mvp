import { EmptyInput, StylistBench, StylistSetParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { bench } from '@/server/stylist';

// The workbench (§5.2): the set's three looks, their drawings, and her wardrobe to style from.
// Polled while a drawing is out, so it allows a steady read.
export const GET = route({
  auth: 'stylist',
  input: EmptyInput,
  params: StylistSetParams,
  output: StylistBench,
  rateLimit: { key: 'stylist.bench', limit: 120, windowSeconds: 60 },
  handler: ({ user, params, req }) =>
    bench({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.setId),
});
