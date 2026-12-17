import type { TwinSpec } from '@robes/core/avatar';
import { describe, expect, it } from 'vitest';
import * as v20 from './v20';
import {
  buildFrameRenderPrompt,
  buildRenderPrompt,
  buildTwinPrompt,
  clothingLine,
  faceOnlyLead,
  TWIN_BACKDROP,
  TWIN_FACE_ONLY,
  VERSION,
} from './v21';

const spec = (over: Partial<TwinSpec> = {}): TwinSpec => ({
  gender: 'woman',
  heightCm: 165,
  sizeUk: 12,
  stops: { shoulders: 0, bust: 0, hips: 0, waist: 0 },
  waistDiff: null,
  age: 45,
  skin: 3,
  hair: 1,
  skinSet: true,
  hairSet: false,
  hasFace: true,
  ...over,
});

describe('avatar v21 — her twin wears the base layer, never her photo’s clothes (Annie, 17 Dec 2026)', () => {
  it('is version 21', () => {
    expect(VERSION).toBe(21);
  });

  it.each([
    ['her', spec()],
    ['him', spec({ gender: 'man', heightCm: 180 })],
  ])(
    'says up front that IMAGE 1 gives only %s face and hair, and its clothes are not drawn',
    (_, s) => {
      const p = buildTwinPrompt(s);
      expect(p).toContain(faceOnlyLead(s.gender));
      expect(p).toContain('is NOT drawn');
      expect(p.indexOf(faceOnlyLead(s.gender))).toBeLessThan(p.indexOf('years old'));
      expect(p).toContain(TWIN_FACE_ONLY);
    },
  );

  it.each([
    ['her, with a face', spec()],
    ['him, with a face', spec({ gender: 'man' })],
    ['a Robes model, no face', spec({ hasFace: false })],
  ])('dresses %s in the base layer alone, as its own CLOTHING section', (_, s) => {
    const p = buildTwinPrompt(s);
    expect(p).toContain(clothingLine(s.gender, s.hasFace));
    expect(p.match(/CLOTHING:/g)).toHaveLength(1);
    expect(p).not.toContain('wears a minimal');
    expect(p).toContain(TWIN_BACKDROP);
  });

  it('names what she must not keep from her photograph', () => {
    const line = clothingLine('woman');
    for (const w of ['cardigan', 'jeans', 'trousers', 'necklace', 'jewellery']) {
      expect(line).toContain(w);
    }
    expect(line).toContain('mid-thigh shorts');
  });

  it('frames her bare feet, never shoes', () => {
    const p = buildTwinPrompt(spec());
    expect(p).toContain('both bare feet fully visible');
    expect(p).not.toContain('shoes');
  });

  it('says nothing of IMAGE 1 when there is no photograph', () => {
    expect(buildTwinPrompt(spec({ hasFace: false }))).not.toContain('IMAGE 1');
  });

  it('leaves renders and frames as v20 wrote them', () => {
    const pieces = [{ name: 'White tee', category: 'Tops', color: 'white', hasImage: false }];
    const twin = { face: true, figure: 'a slim frame.' };
    expect(buildRenderPrompt('woman', pieces, twin)).toBe(
      v20.buildRenderPrompt('woman', pieces, twin),
    );
    expect(buildFrameRenderPrompt('woman', pieces, null, twin)).toBe(
      v20.buildFrameRenderPrompt('woman', pieces, null, twin),
    );
  });
});
