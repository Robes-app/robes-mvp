import { ShopResults, ShopSearchInput } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { route } from '@/server/route';
import { searchShop } from '@/server/shop';

// The Shop's search (look prompt PRD H). Each call is paid for at the catalogue (two searches),
// so it is held to a typing-and-sending pace; nothing it returns is stored (H11).
export const GET = route({
  auth: 'user',
  flag: 'shop',
  input: ShopSearchInput,
  output: ShopResults,
  rateLimit: { key: 'shop.search', limit: 20, windowSeconds: 60 },
  handler: ({ user, input }) => searchShop(verifiedUserId(user.id), input.q),
});
