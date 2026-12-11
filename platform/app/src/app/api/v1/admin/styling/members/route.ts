import { EmptyInput, StylistMembers } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';
import { members } from '@/server/stylist';

// Members a stylist could style (plan 2026-12-10-stylist-first-looks §5.1).
export const GET = route({
  auth: 'stylist',
  input: EmptyInput,
  output: StylistMembers,
  rateLimit: { key: 'stylist.members', limit: 60, windowSeconds: 60 },
  handler: ({ user, req }) => members({ admin: verifiedUserId(user.id), ip: clientIp(req) }),
});
