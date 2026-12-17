import { EmptyInput, Today } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { forSlotClient } from '@/server/plan-slots';
import { route } from '@/server/route';
import { loadToday } from '@/server/today';

export const GET = route({
  auth: 'user',
  input: EmptyInput,
  output: Today,
  rateLimit: { key: 'today.get', limit: 240, windowSeconds: 60 },
  handler: async ({ user, req }) => forSlotClient(await loadToday(verifiedUserId(user.id)), req),
});
