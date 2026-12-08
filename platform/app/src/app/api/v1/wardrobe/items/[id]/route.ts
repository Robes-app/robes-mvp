import { ApiError } from '@robes/api';
import { Deleted, EmptyInput, Piece, PieceParams, UpdatePieceInput } from '@robes/contracts';
import { detailOf } from '@robes/core/taxonomy';
import { lengthChoicesOf } from '@robes/core/wardrobe';
import { HeroRackFull, verifiedUserId } from '@robes/db';
import { repos } from '@/server/db';
import { route } from '@/server/route';
import { loadPiece } from '@/server/wardrobe';

export const GET = route({
  auth: 'user',
  input: EmptyInput,
  params: PieceParams,
  output: Piece,
  handler: ({ user, params }) => loadPiece(verifiedUserId(user.id), params.id),
});

export const PATCH = route({
  auth: 'user',
  input: UpdatePieceInput,
  params: PieceParams,
  output: Piece,
  rateLimit: { key: 'wardrobe.update', limit: 120, windowSeconds: 60 },
  handler: async ({ user, input, params }) => {
    const userId = verifiedUserId(user.id);
    const { heroPosition, hero, wearFor, detail, length, ...fields } = input;
    // Her length must be one of the piece's own (as it will be after this change): checked before
    // anything is written.
    if (length) {
      const before = await repos.wardrobe.get(userId, params.id);
      if (!before) throw new ApiError('not_found');
      if (!lengthChoicesOf({ ...before, ...fields }).includes(length)) {
        throw new ApiError('invalid_input');
      }
    }
    try {
      const updated = await repos.wardrobe.edit(userId, params.id, fields, {
        position: heroPosition,
        star: hero,
      });
      if (!updated) throw new ApiError('not_found');
      // What she wears it for lives in the tag namespace, not a column on the piece.
      if (wearFor) await repos.wardrobe.setWearTags(userId, params.id, wearFor);
      // Her words for its defining detail live beside Robes' read of the piece, marked as hers.
      if (detail !== undefined) {
        await repos.wardrobe.setDetail(userId, params.id, detailOf(detail));
      }
      // Where its hem falls, as she set it: hers, never a read's.
      if (length !== undefined) await repos.wardrobe.setLength(userId, params.id, length);
    } catch (err) {
      // The Hero Rack holds ten; nothing was written and the client says so (legacy __waHeroToggle).
      if (err instanceof HeroRackFull) throw new ApiError('conflict');
      throw err;
    }
    return loadPiece(userId, params.id);
  },
});

// Soft delete; the client shows Undo for ≥6s and calls /restore (UX-15).
export const DELETE = route({
  auth: 'user',
  input: EmptyInput,
  params: PieceParams,
  output: Deleted,
  rateLimit: { key: 'wardrobe.delete', limit: 120, windowSeconds: 60 },
  handler: async ({ user, params }) => {
    if (!(await repos.wardrobe.remove(verifiedUserId(user.id), params.id))) {
      throw new ApiError('not_found');
    }
    return { ok: true as const };
  },
});
