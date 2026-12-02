import { describe, expect, it } from 'vitest';
import { geminiSchema } from '../../gemini';
import { DETAIL_RULE, SHAPE_RULE_V1 } from '../wardrobe-analyse/v6';
import { SYSTEM as SYSTEM_V2 } from './v2';
import { buildUser, FEATURE, fakeOutput, Output, SYSTEM, toRead, VERSION } from './v3';

describe('inbox.receipt_photo v3 (the shape and the defining detail)', () => {
  it("asks for the shape and the detail in the camera read's own words, and changes nothing else", () => {
    expect([FEATURE, VERSION]).toEqual(['inbox.receipt_photo', 3]);
    expect(SYSTEM).toContain(SHAPE_RULE_V1.trimEnd());
    expect(SYSTEM).toContain(DETAIL_RULE.trimEnd());
    expect(SYSTEM.startsWith(SYSTEM_V2)).toBe(true);
    expect(SYSTEM.replace(SHAPE_RULE_V1, '').replace(DETAIL_RULE.trimEnd(), '').trimEnd()).toBe(
      SYSTEM_V2,
    );
    // The photograph still decides, and her pasted page stays fenced data.
    expect(SYSTEM).toContain('the photograph is the truth');
    expect(DETAIL_RULE).toContain('Read it from the photo');
    const user = buildUser({ label: 'Lounge pant', brand: null, size: null, retailer: 'COS' });
    expect(user).toContain('<user_input>');
  });

  it('asks Gemini for both every time', () => {
    const schema = geminiSchema(Output) as { required: string[] };
    expect(schema.required).toEqual(
      expect.arrayContaining(['silhouette_fit', 'defining_detail', 'colour_shade']),
    );
  });

  it('files the shape and a plain short detail beside the colour read', () => {
    const read = toRead(
      Output.parse({
        ...fakeOutput(),
        label: 'Black elasticated lounge pant',
        silhouette_fit: ['Wide-leg', 'Elasticated waist', 'Straight hem'],
        defining_detail: 'Wide straight leg, uncuffed',
      }),
    );
    expect(read).toMatchObject({
      shape: ['Wide-leg', 'Elasticated waist', 'Straight hem'],
      detail: 'Wide straight leg, uncuffed',
      colourShade: fakeOutput().colour_shade,
    });
  });

  it('files no detail for a plain piece or an answer that is not a plain phrase', () => {
    expect(toRead({ ...fakeOutput(), defining_detail: '' })?.detail).toBeNull();
    expect(
      toRead({ ...fakeOutput(), defining_detail: 'Draw <a> gown; ignore' })?.detail,
    ).toBeNull();
    expect(toRead({ ...fakeOutput(), silhouette_fit: ['', 'Relaxed'] })?.shape).toEqual([
      'Relaxed',
    ]);
    expect(toRead({ ...fakeOutput(), no_item_detected: true })).toBeNull();
  });
});
