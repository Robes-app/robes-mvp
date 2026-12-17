import * as v2 from './v2';

// v3 (Jenny, 7 Dec 2026): the re-read of an older piece's shape and detail names a length only
// when the photo shows where the hem falls on a body (wardrobe-analyse v7's LENGTH rule), as the
// camera read now does. Asked only when the shape or the detail is asked; colour alone needs no
// length. Everything else is v2's.
export * from './v2';
export const VERSION = 3;

// The camera read's LENGTH rule in words that name no field, since a re-read asks only for what
// the piece lacks.
export const LENGTH_RULE =
  'LENGTH: name how long the piece is ("cropped", "midi", "maxi", "longline", "ankle-length" and the like) ONLY when the photo shows it worn on a person, where its hem plainly sits against the body. On a hanger, folded, laid flat or standing by itself, its length cannot be judged: leave it out, and never guess one. "Mini" for a plainly short skirt, dress or shorts is the one exception.';

export function buildUser(...args: Parameters<typeof v2.buildUser>): string {
  const [, need] = args;
  const user = v2.buildUser(...args);
  if (!need.shape && !need.detail) return user;
  const at = user.indexOf('\nIf you cannot see that piece clearly');
  return at < 0
    ? `${user}\n${LENGTH_RULE}`
    : `${user.slice(0, at)}\n${LENGTH_RULE}${user.slice(at)}`;
}
