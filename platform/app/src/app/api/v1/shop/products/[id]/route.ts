import { EmptyInput, ShopItem, ShopProductParams } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { route } from '@/server/route';
import { shopProduct } from '@/server/shop';

// One Shop piece's page (Shop tab design, 2 Dec): read again from the catalogue by its id, held to
// her market and her level like the search, and never stored. Paid for at the catalogue, so it is
// held to a browsing pace.
export const GET = route({
  auth: 'user',
  flag: 'shop',
  params: ShopProductParams,
  input: EmptyInput,
  output: ShopItem,
  rateLimit: { key: 'shop.product', limit: 60, windowSeconds: 60 },
  handler: ({ user, params }) => shopProduct(verifiedUserId(user.id), params.id),
});
