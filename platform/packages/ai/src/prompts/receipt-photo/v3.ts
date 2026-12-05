import { detailOf, shapeOf } from '@robes/core';
import type { z } from 'zod';
import { Output as AnalyseOutputV1 } from '../wardrobe-analyse/v1';
import { Output as AnalyseOutputV6, DETAIL_RULE, SHAPE_RULE_V1 } from '../wardrobe-analyse/v6';
import {
  fakeOutput as fakeOutputV2,
  Output as OutputV2,
  type PhotoRead as PhotoReadV2,
  SYSTEM as SYSTEM_V2,
  toRead as toReadV2,
} from './v2';

// v3 (2026-12-02, tester Michelle, 1 Dec: a "Black elasticated lounge pant" pasted from a shop was
// drawn on her model as cuffed joggers in the wrong fabric). The image prompts name a piece's
// shape and its one defining detail from its photo read, and only the camera read
// (wardrobe-analyse) asked for them: a link's piece reached the drawing with neither. The product
// photo is now asked both, in the camera read's own words and schema, and they file the same way.
export { buildUser, FEATURE, type Line } from './v2';
export const VERSION = 3;

export const Output = OutputV2.extend({
  silhouette_fit: AnalyseOutputV1.shape.silhouette_fit,
  defining_detail: AnalyseOutputV6.shape.defining_detail,
});
export type Output = z.infer<typeof Output>;

export const SYSTEM = `${SYSTEM_V2}\n${SHAPE_RULE_V1}${DETAIL_RULE}`.trimEnd();

export interface PhotoRead extends PhotoReadV2 {
  // item_dna.structural_dna.silhouette_fit, as the camera read files it.
  shape: string[];
  // item_dna.structural_dna.defining_detail: a plain short phrase, or none.
  detail: string | null;
}

export function toRead(out: Output): PhotoRead | null {
  const base = toReadV2(out);
  if (!base) return null;
  return { ...base, shape: shapeOf(out.silhouette_fit), detail: detailOf(out.defining_detail) };
}

// A canned answer for the fake provider (dev, e2e): a photo of a pink tracksuit top.
export function fakeOutput(): Output {
  return {
    ...fakeOutputV2(),
    silhouette_fit: ['Zip-through', 'Relaxed'],
    defining_detail: 'Contrast white piping',
  };
}
