import { ShopWishInput, Wish } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { route } from '@/server/route';
import { wishFromShop } from '@/server/shop';

// The heart on a Shop piece (look prompt PRD H6): the wish is written from the catalogue's record
// of the piece, read by id; the request names the piece and nothing else.
export const POST = route({
  auth: 'user',
  flag: 'shop',
  input: ShopWishInput,
  output: Wish,
  status: 201,
  rateLimit: { key: 'shop.wish', limit: 60, windowSeconds: 60 },
  handler: ({ user, input }) => wishFromShop(verifiedUserId(user.id), input.productId),
});
