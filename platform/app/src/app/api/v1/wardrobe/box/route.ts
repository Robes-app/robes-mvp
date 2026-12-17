import { EmptyInput, WardrobeBox } from '@robes/contracts';
import { libertyState } from '@robes/core/wardrobe-box';
import { verifiedUserId } from '@robes/db';
import { repos } from '@/server/db';
import { route } from '@/server/route';

// The wardrobe box (PRD 14 Dec 2026; on the Wardrobe since 16 Dec): her Owned count, live, and Liberty's looks once sent.
export const GET = route({
  auth: 'user',
  input: EmptyInput,
  output: WardrobeBox,
  rateLimit: { key: 'wardrobe.box', limit: 240, windowSeconds: 60 },
  handler: async ({ user }) => {
    const userId = verifiedUserId(user.id);
    const [pieces, stylist] = await Promise.all([
      repos.wardrobe.count(userId),
      repos.looks.stylistLooks(userId),
    ]);
    return { pieces, liberty: libertyState(stylist.sent, stylist.waiting) };
  },
});
