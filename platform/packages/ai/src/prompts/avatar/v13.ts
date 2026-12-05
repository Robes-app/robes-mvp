import type { TwinSpec } from '@robes/core/avatar';
import { photoLeads } from '../garments';
import { twinDescriptor as v3Descriptor, buildTwinPrompt as v3TwinPrompt } from './v3';
import * as v12 from './v12';

// v13 (testers, Dec 2026), on v12's hems, two changes:
//   1. Height in bands. v3 named it only at the extremes (petite at 158 cm or less, tall from
//      175 cm, 186 cm for him), so every height between drew the same figure and a tester saw
//      hers "did nothing". Her figure line now opens with her height band and the leg line it
//      gives, in every band. It reaches the twin draw (avatar.twin) and, through twinFigureLine,
//      every render and frame line "Her figure, as IMAGE 1 shows it: …". Her portrait still leads:
//      on a render the line restates what IMAGE 1 shows, and the band guides only her proportions.
//      No height (null) says nothing of it, as before.
//   2. A photographed piece's photograph leads (garments.ts photoLeads): it decides the cut,
//      length, hem, fabric and colour, and the name only says which piece it is. A piece drawn
//      from words alone keeps v11's line.
// Everything else is v12's.
export * from './v12';
export const VERSION = 13;

export type RenderPiece = v12.RenderPiece;

// A band: up to and including `upTo` cm, how her height reads beside the average, and the leg
// line it gives. Proportions only, never a number to measure the drawing by.
type Band = { upTo: number; height: string; legs: string };

// UK adults average about 164 cm (women) and 178 cm (men), with a spread of about 7 cm. The
// average band sits a few cm either side of that (hers holds TWIN_DEFAULTS' 165 cm), the bands
// beside it reach about one spread out, and the extremes keep v3's lines: petite at 158 cm or
// less (about 5'2", the UK petite ranges), tall from 175 cm (about 5'9", where tall ranges start)
// and from 186 cm for him.
const HER_BANDS: readonly Band[] = [
  { upTo: 158, height: 'a petite height', legs: 'with a shorter leg line' },
  {
    upTo: 161,
    height: 'a height a little below average',
    legs: 'with a slightly shorter leg line',
  },
  { upTo: 167, height: 'an average height', legs: 'with balanced proportions' },
  { upTo: 174, height: 'a height a little above average', legs: 'with a slightly longer leg line' },
  { upTo: Number.POSITIVE_INFINITY, height: 'a tall height', legs: 'long-limbed' },
];
const HIS_BANDS: readonly Band[] = [
  { upTo: 167, height: 'a short height', legs: 'with a shorter leg line' },
  {
    upTo: 173,
    height: 'a height a little below average',
    legs: 'with a slightly shorter leg line',
  },
  { upTo: 181, height: 'an average height', legs: 'with balanced proportions' },
  { upTo: 185, height: 'a height a little above average', legs: 'with a slightly longer leg line' },
  { upTo: Number.POSITIVE_INFINITY, height: 'a tall height', legs: 'long-limbed' },
];

// Her height band in words, '' with no height: "an average height for a woman (165 cm), with
// balanced proportions".
export function heightLead(gender: TwinSpec['gender'], heightCm: number | null): string {
  if (heightCm === null || !Number.isFinite(heightCm)) return '';
  const man = gender === 'man';
  const band = (man ? HIS_BANDS : HER_BANDS).find((b) => heightCm <= b.upTo) as Band;
  return `${band.height} for a ${man ? 'man' : 'woman'} (${Math.round(heightCm)} cm), ${band.legs}`;
}

// v9's line drawn without her height (so without v3's extremes), led by her band.
export function twinFigureLine(s: TwinSpec): string {
  const line = v12.twinFigureLine({ ...s, heightCm: null });
  const lead = heightLead(s.gender, s.heightCm);
  return lead ? `${lead}, ${line}` : line;
}

export function twinDescriptor(s: TwinSpec): string {
  return v3Descriptor(s, twinFigureLine);
}

export function buildTwinPrompt(s: TwinSpec): string {
  return v3TwinPrompt(s, twinFigureLine);
}

export function buildFrameRenderPrompt(
  ...args: Parameters<typeof v12.buildFrameRenderPrompt>
): string {
  return photoLeads(v12.buildFrameRenderPrompt(...args));
}

export function buildRenderPrompt(...args: Parameters<typeof v12.buildRenderPrompt>): string {
  return photoLeads(v12.buildRenderPrompt(...args));
}
