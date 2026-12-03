import { BriefLineParams, EmptyInput, StyleDna } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { route } from '@/server/route';
import { forClient } from '@/server/style-types';
import { answerObservation } from '@/server/twin';

export const POST = route({
  auth: 'user',
  input: EmptyInput,
  params: BriefLineParams,
  output: StyleDna,
  rateLimit: { key: 'me.dna.observations', limit: 60, windowSeconds: 60 },
  handler: async ({ user, params, req }) =>
    forClient(await answerObservation(verifiedUserId(user.id), params.id, 'dismiss'), req),
});
