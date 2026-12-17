import { CreateUploadOutput, StylistPhotoInput, StylistSetParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { startPhoto } from '@/server/stylist';

// Add to wishlist by photo (Annie, 11 Dec): a presigned PUT for a photo stored in her account, on
// her yes to photo reading. It reaches her wishlist only with a look that is sent.
export const POST = route({
  auth: 'stylist',
  flag: 'uploads',
  input: StylistPhotoInput,
  params: StylistSetParams,
  output: CreateUploadOutput,
  status: 201,
  rateLimit: { key: 'stylist.photos.create', limit: 30, windowSeconds: 60 },
  handler: ({ user, params, input, req }) =>
    startPhoto({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.setId, input),
});
