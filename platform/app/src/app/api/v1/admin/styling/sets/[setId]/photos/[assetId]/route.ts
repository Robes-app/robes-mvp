import { EmptyInput, StylistPhoto, StylistPhotoParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { photo } from '@/server/stylist';

// A photo added for her, while it renders.
export const GET = route({
  auth: 'stylist',
  input: EmptyInput,
  params: StylistPhotoParams,
  output: StylistPhoto,
  rateLimit: { key: 'stylist.photos.get', limit: 120, windowSeconds: 60 },
  handler: ({ user, params, req }) =>
    photo({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.setId, params.assetId),
});
