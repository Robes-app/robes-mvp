import * as analyseV6 from '../wardrobe-analyse/v6';
import * as analyseV7 from '../wardrobe-analyse/v7';
import * as v5 from './v5';

// v6 (Jenny, 7 Dec 2026): a length is named only when the photo shows where the hem falls on a
// body (wardrobe-analyse v7's LENGTH rule). Both steps carry it: the first names each piece, the
// second writes its shape and detail. A hanger shot of her ankle-length skirt was named "midi",
// and her turtleneck read "Cropped", and her looks were drawn to those words. Everything else is
// v5's.
export * from './v5';
export const VERSION = 6;

export function findRules(): string {
  return `${v5.findRules()}${analyseV7.LENGTH_RULE}`;
}

export function buildFindUser(...args: Parameters<typeof v5.buildFindUser>): string {
  return v5.buildFindUser(...args).replace(v5.findRules(), findRules());
}

export function buildDetailUser(...args: Parameters<typeof v5.buildDetailUser>): string {
  return v5.buildDetailUser(...args).replace(analyseV6.buildUser(), analyseV7.buildUser());
}
