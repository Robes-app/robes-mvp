import { PatchStylistLookInput, StylistLook, StylistLookParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { updateLook } from '@/server/stylist';

// One workbench look's rack, name, note, tags and seasons (§5.2).
export const PATCH = route({
  auth: 'stylist',
  input: PatchStylistLookInput,
  params: StylistLookParams,
  output: StylistLook,
  rateLimit: { key: 'stylist.look.update', limit: 120, windowSeconds: 60 },
  handler: ({ user, params, input, req }) =>
    updateLook({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.id, input),
});
