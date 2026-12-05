import type { TwinSpec } from '@robes/core/avatar';
import { describe, expect, it } from 'vitest';
import * as v13 from './v13';
import {
  buildFrameRenderPrompt,
  buildRenderPrompt,
  buildTwinPrompt,
  TWIN_BACKDROP,
  TWIN_FACE_ONLY,
  VERSION,
} from './v14';

const spec = (over: Partial<TwinSpec> = {}): TwinSpec => ({
  gender: 'woman',
  heightCm: 165,
  sizeUk: 10,
  stops: { shoulders: 0, bust: 0, hips: 0, waist: 0 },
  waistDiff: null,
  age: 35,
  skin: 3,
  hair: 1,
  skinSet: false,
  hairSet: false,
  hasFace: true,
  ...over,
});

describe('avatar v14 — every twin on the same backdrop (Dec 2026)', () => {
  it('is version 14', () => {
    expect(VERSION).toBe(14);
  });

  it('takes only her face and hair from her photograph, never its setting', () => {
    const p = buildTwinPrompt(spec());
    expect(p).toContain(TWIN_FACE_ONLY);
    expect(p.indexOf('Reproduce her face exactly')).toBeLessThan(p.indexOf(TWIN_FACE_ONLY));
  });

  it.each([
    ['her, with a face', spec()],
    ['him, with a face', spec({ gender: 'man', heightCm: 180 })],
    ['a Robes model, no face', spec({ hasFace: false })],
  ])('spells out the one backdrop for %s, replacing v13’s clause', (_, s) => {
    const p = buildTwinPrompt(s);
    expect(p).toContain(TWIN_BACKDROP);
    expect(p).not.toContain('clean warm-grey studio backdrop');
    expect(p.endsWith('no text overlays, no collage, one single image.')).toBe(true);
    expect(p.startsWith(v13.buildTwinPrompt(s).split(' Soft even daylight')[0] ?? '')).toBe(true);
  });

  it('says nothing of IMAGE 1 when there is no photograph', () => {
    expect(buildTwinPrompt(spec({ hasFace: false }))).not.toContain('IMAGE 1');
  });

  it('leaves renders and frames as v13 wrote them', () => {
    const pieces = [{ name: 'White tee', category: 'Tops', color: 'white', hasImage: false }];
    const twin = { face: true, figure: 'a slim frame.' };
    expect(buildRenderPrompt('woman', pieces, twin)).toBe(
      v13.buildRenderPrompt('woman', pieces, twin),
    );
    expect(buildFrameRenderPrompt('woman', pieces, null, twin)).toBe(
      v13.buildFrameRenderPrompt('woman', pieces, null, twin),
    );
  });
});
