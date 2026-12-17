import * as v6 from './v6';

// v7 (Jenny, 7 Dec 2026): a length is named only when the photo shows where the hem falls on a
// body. Her ribbed turtleneck was read "Cropped" (detail "Cropped ribbed knit turtleneck"), her
// velvet jacket named "Black cropped velvet jacket" and her ankle-length satin skirt "Navy satin
// midi skirt", each from a photo of it on a hanger, and her looks were drawn to those words. On a
// hanger, folded or laid flat there is no body to read a hem against, so the read now leaves the
// length out of the name, the shape and the detail there; the drawing takes it from the photo.
export * from './v6';
export const VERSION = 7;

export const LENGTH_RULE = `LENGTH: name how long a piece is ("cropped", "midi", "maxi", "longline", "ankle-length", "full-length" and the like) in "label", "silhouette_fit" or "defining_detail" ONLY when the photo shows it worn on a person, where its hem plainly sits against the body. On a hanger, folded, laid flat or standing by itself, its length cannot be judged: leave the length out of all three, and never guess one. "Mini" for a plainly short skirt, dress or shorts is the one exception.
`;

export function buildUser(): string {
  return v6.buildUser().replace(v6.WORN_RULE, `${v6.WORN_RULE}${LENGTH_RULE}`);
}

export function toPiece(out: v6.Output): v6.AnalysedPiece {
  const piece = v6.toPiece(out);
  return { ...piece, itemDna: { ...piece.itemDna, prompt_version: VERSION } };
}
