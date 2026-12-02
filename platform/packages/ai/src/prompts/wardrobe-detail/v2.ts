import { detailOf, shapeOf } from '@robes/core';
import { COLOUR_EXTRA_MAX, pattern, resolveShade } from '@robes/core/colour';
import { z } from 'zod';
import { fenceUserText } from '../../fence';
import { Output as AnalyseOutputV1 } from '../wardrobe-analyse/v1';
import { Output as AnalyseOutputV3, COLOUR_RULES } from '../wardrobe-analyse/v3';
import { Output as AnalyseOutputV6, DETAIL_RULE, SHAPE_RULE_V1 } from '../wardrobe-analyse/v6';
import { SYSTEM as SYSTEM_V1 } from './v1';

// v2 (2026-12-02, tester Michelle, 1 Dec: pieces pasted from a shop link or brought over from the
// legacy app were drawn wrong on her model). The drawing prompts name a piece's shape and its
// defining detail from its photo read, and its colour: a link's read never asked for the first
// two, the legacy app filed neither, and some of those pieces have no colour. The re-read now
// asks a piece's photograph for whichever of the three it lacks, each in the camera read's own
// words (wardrobe-analyse v1/v3/v6) so a re-read piece and a new piece are read to one standard.
// Its own ledger feature, so the estimate prices it from its own calls and never from v1's
// single question.
export const FEATURE = 'wardrobe.reread';
export const VERSION = 2;

export const SYSTEM = SYSTEM_V1.replace(
  'answer one question about it',
  'answer only what is asked about it',
);

// What a piece lacks, and so what its photograph is asked.
export interface Need {
  detail: boolean;
  shape: boolean;
  colour: boolean;
}

const DETAIL = { defining_detail: AnalyseOutputV6.shape.defining_detail };
const SHAPE = { silhouette_fit: AnalyseOutputV1.shape.silhouette_fit };
const COLOUR = {
  colour_shade: AnalyseOutputV3.shape.colour_shade,
  colour_extra: AnalyseOutputV3.shape.colour_extra,
  print: AnalyseOutputV3.shape.print,
  colour_check: AnalyseOutputV3.shape.colour_check,
  color: AnalyseOutputV1.shape.color,
};

const Full = z.object({ ...DETAIL, ...SHAPE, ...COLOUR });
type Field = keyof typeof Full.shape;

// Every answer the re-read can hold; each call asks only for its piece's own (`outputFor`).
export const Output = Full.partial();
export type Output = z.infer<typeof Output>;

// The schema for one piece: every field it lacks, each required.
export function outputFor(need: Need): z.ZodType<Output> {
  const fields = [
    ...(need.detail ? Object.keys(DETAIL) : []),
    ...(need.shape ? Object.keys(SHAPE) : []),
    ...(need.colour ? Object.keys(COLOUR) : []),
  ] as Field[];
  return Full.pick(Object.fromEntries(fields.map((f) => [f, true])) as Record<Field, true>);
}

// Her name for the piece and its category say which piece in the frame is meant; they are her
// words, so they are fenced.
export function buildUser(piece: { label: string; category: string | null }, need: Need): string {
  const named = [piece.label, piece.category].filter((v) => v?.trim()).join(' · ');
  const rules = [
    need.shape ? SHAPE_RULE_V1 : '',
    need.detail ? DETAIL_RULE : '',
    need.colour ? COLOUR_RULES : '',
  ].join('');
  const blank = [need.detail ? 'the detail ""' : '', need.shape ? 'the shape []' : '']
    .filter(Boolean)
    .join(' and ');
  return `This photo shows a piece she owns, filed as:
${fenceUserText(named, 200)}
Look only at that piece, whatever else is in the photo.

${rules.trimEnd()}${blank ? `\nIf you cannot see that piece clearly, answer ${blank}.` : ''}`;
}

export interface Fill {
  shape: string[];
  detail: string | null;
  colour: {
    color: string;
    colourShade: string;
    colourExtra: string[];
    print: string | null;
    check: boolean;
  } | null;
}

// What the photograph said, cleaned as the camera read cleans it: the shape's words, a plain short
// detail, and the shade deciding the colour word.
export function toFill(out: Output): Fill {
  const main = out.colour_shade
    ? resolveShade({ id: out.colour_shade, name: out.color ?? '' })
    : null;
  const extra = [
    ...new Set(
      (out.colour_extra ?? [])
        .map((x) => resolveShade({ id: x, name: x })?.id)
        .filter((id): id is string => !!id && id !== main?.id),
    ),
  ].slice(0, COLOUR_EXTRA_MAX);
  return {
    shape: shapeOf(out.silhouette_fit),
    detail: detailOf(out.defining_detail),
    colour: main
      ? {
          color: main.name,
          colourShade: main.id,
          colourExtra: extra,
          print: out.print ? (pattern(out.print)?.id ?? null) : null,
          check: out.colour_check === true,
        }
      : null,
  };
}

export function fakeOutput(): Output {
  return {
    defining_detail: 'Strong padded shoulder',
    silhouette_fit: ['Longline', 'Single-breasted'],
    colour_shade: 'camel',
    colour_extra: [],
    print: 'plain',
    colour_check: false,
    color: 'Camel',
  };
}
