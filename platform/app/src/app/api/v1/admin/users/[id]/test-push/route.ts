import { AdminUserParams, SendTestPushInput, TestPushSent } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { sendTestPush } from '@/server/admin';
import { clientIp } from '@/server/client-ip';
import { route } from '@/server/route';

// A test push to a member's phones (Admin › a member), sent by the notify tick. Audited.
export const POST = route({
  auth: 'admin',
  input: SendTestPushInput,
  params: AdminUserParams,
  output: TestPushSent,
  rateLimit: { key: 'admin.users.testPush', limit: 10, windowSeconds: 60 },
  handler: ({ user, input, params, req }) =>
    sendTestPush({ admin: verifiedUserId(user.id), ip: clientIp(req) }, params.id, input.kind),
});
