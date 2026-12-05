import { EmptyInput, StyleDna, UpdateStyleDnaInput } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { route } from '@/server/route';
import { forClient, knowsStylesV2 } from '@/server/style-types';
import { loadStyleDna, updateStyleDna } from '@/server/twin';

export const GET = route({
  auth: 'user',
  input: EmptyInput,
  output: StyleDna,
  handler: async ({ user, req }) => forClient(await loadStyleDna(verifiedUserId(user.id)), req),
});

export const PATCH = route({
  auth: 'user',
  input: UpdateStyleDnaInput,
  output: StyleDna,
  rateLimit: { key: 'me.dna.update', limit: 60, windowSeconds: 60 },
  handler: async ({ user, input, req }) =>
    forClient(await updateStyleDna(verifiedUserId(user.id), input, knowsStylesV2(req)), req),
});
