import { PieceParams, PieceRotateInput, PieceRotateOutput } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { route } from '@/server/route';
import { rotatePiece } from '@/server/wardrobe';

// Rotate: her photograph of the piece turned clockwise, cutout and all, by RenditionFn; the piece
// takes it once it is ready. What Robes read from it, and anything she has set, stays as it is —
// no re-read, no quota spent.
export const POST = route({
  auth: 'user',
  input: PieceRotateInput,
  params: PieceParams,
  output: PieceRotateOutput,
  rateLimit: { key: 'wardrobe.rotate', limit: 30, windowSeconds: 60 },
  handler: ({ user, input, params }) =>
    rotatePiece(verifiedUserId(user.id), params.id, input.degrees),
});
