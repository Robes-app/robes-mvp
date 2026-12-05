import { CreateUploadInput, CreateUploadOutput } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { asksAiConsent } from '@/server/consents';
import { route } from '@/server/route';
import { uploadDeps } from '@/server/upload-deps';
import { createUpload } from '@/server/uploads';

export const POST = route({
  auth: 'user',
  flag: 'uploads',
  input: CreateUploadInput,
  output: CreateUploadOutput,
  status: 201,
  rateLimit: { key: 'uploads.create', limit: 30, windowSeconds: 60 },
  handler: ({ user, input, req }) =>
    createUpload(uploadDeps, verifiedUserId(user.id), input, asksAiConsent(req)),
});
