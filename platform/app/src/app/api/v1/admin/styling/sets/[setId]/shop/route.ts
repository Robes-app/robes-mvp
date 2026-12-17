import { ShopResults, ShopSearchInput, StylistSetParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { shopFor } from '@/server/stylist';

// The Shop for her (§5.2), in her market and within her level, as her own search runs. Each call
// is paid for at the catalogue, so it keeps the Shop's own pace; nothing it returns is stored.
export const GET = route({
  auth: 'stylist',
  flag: 'shop',
  input: ShopSearchInput,
  params: StylistSetParams,
  output: ShopResults,
  rateLimit: { key: 'stylist.shop', limit: 20, windowSeconds: 60 },
  handler: ({ user, params, input, req }) =>
    shopFor({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.setId, input.q),
});
