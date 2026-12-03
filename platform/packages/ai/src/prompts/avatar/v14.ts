import type { TwinSpec } from '@robes/core/avatar';
import * as v13 from './v13';

// v14 (Dec 2026), on v13, one change: every twin stands on the same backdrop.
// The twin draw sends her close-up as IMAGE 1 and asks for her face "as photographed", and the
// backdrop was one closing clause ("clean warm-grey studio backdrop"). Nothing said to leave the
// photograph's surroundings behind, so the model carried them over: a white wall and wooden floor
// from one tester's selfie, a tree from another's. Now IMAGE 1 gives her face and hair only,
// never its setting, light or clothes, and the backdrop is spelled out as one seamless warm-grey
// studio sweep with nothing else in the frame. A twin drawn without a face (the Robes models)
// gets the same backdrop line. Renders and frames are v13's: they copy the twin, so a clean twin
// gives a clean render.
export * from './v13';
export const VERSION = 14;

export type RenderPiece = v13.RenderPiece;

export const TWIN_BACKDROP =
  'BACKGROUND: the same plain seamless studio backdrop every time — one continuous warm mid-grey paper sweep, wall and floor the same even colour with no visible seam, horizon or corner, lit by soft even daylight with a soft shadow at the feet. Nothing else in the frame: no room, no painted wall, no floorboards, no skirting, no furniture, no doors, no windows, no plants, no trees, no outdoors, no props.';

export const TWIN_FACE_ONLY =
  'Take ONLY the face and hair from IMAGE 1. Ignore everything else in that photograph — its background, room, walls, floor, furniture, plants, trees, sky, lighting and clothes never appear in this image.';

// v3's closing clause, which held the whole backdrop.
const V13_STUDIO =
  'Soft even daylight, clean warm-grey studio backdrop, photorealistic editorial photography, no text overlays, no collage, one single image.';

export function buildTwinPrompt(s: TwinSpec): string {
  const faceOnly = s.hasFace ? `${TWIN_FACE_ONLY} ` : '';
  return v13
    .buildTwinPrompt(s)
    .replace(
      V13_STUDIO,
      `${faceOnly}${TWIN_BACKDROP} Photorealistic editorial photography, no text overlays, no collage, one single image.`,
    );
}
