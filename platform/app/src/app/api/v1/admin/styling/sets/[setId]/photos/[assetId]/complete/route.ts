import { EmptyInput, StylistPhoto, StylistPhotoParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { completePhoto } from '@/server/stylist';

// After the PUT: the photo is in storage, on its way to its renditions.
export const POST = route({
  auth: 'stylist',
  flag: 'uploads',
  input: EmptyInput,
  params: StylistPhotoParams,
  output: StylistPhoto,
  rateLimit: { key: 'stylist.photos.complete', limit: 60, windowSeconds: 60 },
  handler: ({ user, params, req }) =>
    completePhoto(
      { admin: verifiedUserId(user.id), ip: clientIp(req) },
      params.setId,
      params.assetId,
    ),
});
