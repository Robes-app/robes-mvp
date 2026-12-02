import type { TwinSpec } from '@robes/core/avatar';
import { TWIN_DEFAULTS } from '@robes/core/avatar';
import { describe, expect, it } from 'vitest';
import {
  buildFrameRenderPrompt as v11Frame,
  twinFigureLine as v11Line,
  buildRenderPrompt as v11Render,
  buildTwinPrompt as v11Twin,
} from './v11';
import {
  buildFrameRenderPrompt,
  buildRenderPrompt,
  buildTwinPrompt,
  heightLead,
  twinDescriptor,
  twinFigureLine,
  VERSION,
} from './v13';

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

describe('avatar v13 — height in bands (Dec 2026)', () => {
  it('is version 12', () => {
    expect(VERSION).toBe(13);
  });

  it.each([
    [140, 'a petite height for a woman (140 cm), with a shorter leg line'],
    [158, 'a petite height for a woman (158 cm), with a shorter leg line'],
    [159, 'a height a little below average for a woman (159 cm), with a slightly shorter leg line'],
    [161, 'a height a little below average for a woman (161 cm), with a slightly shorter leg line'],
    [162, 'an average height for a woman (162 cm), with balanced proportions'],
    [167, 'an average height for a woman (167 cm), with balanced proportions'],
    [168, 'a height a little above average for a woman (168 cm), with a slightly longer leg line'],
    [174, 'a height a little above average for a woman (174 cm), with a slightly longer leg line'],
    [175, 'a tall height for a woman (175 cm), long-limbed'],
    [210, 'a tall height for a woman (210 cm), long-limbed'],
  ])('reads her %i cm as its band', (cm, words) => {
    expect(heightLead('woman', cm)).toBe(words);
  });

  it.each([
    [167, 'a short height for a man (167 cm), with a shorter leg line'],
    [168, 'a height a little below average for a man (168 cm), with a slightly shorter leg line'],
    [173, 'a height a little below average for a man (173 cm), with a slightly shorter leg line'],
    [174, 'an average height for a man (174 cm), with balanced proportions'],
    [181, 'an average height for a man (181 cm), with balanced proportions'],
    [182, 'a height a little above average for a man (182 cm), with a slightly longer leg line'],
    [185, 'a height a little above average for a man (185 cm), with a slightly longer leg line'],
    [186, 'a tall height for a man (186 cm), long-limbed'],
  ])('reads his %i cm as its band', (cm, words) => {
    expect(heightLead('man', cm)).toBe(words);
  });

  it('says something in every band: the twin’s default height reads as average', () => {
    expect(twinFigureLine(spec({ heightCm: TWIN_DEFAULTS.heightCm }))).toBe(
      'an average height for a woman (165 cm), with balanced proportions, a slim frame.',
    );
  });

  it('says nothing of height when she has given none, as v11', () => {
    expect(heightLead('woman', null)).toBe('');
    // A row read before it had a height column, as an older test fixture.
    expect(heightLead('man', undefined as unknown as null)).toBe('');
    const none = spec({ heightCm: null });
    expect(twinFigureLine(none)).toBe(v11Line(none));
    expect(buildTwinPrompt(none)).toBe(v11Twin(none));
    expect(twinFigureLine(none)).not.toMatch(/height|petite|tall|cm\b/);
  });

  it('replaces v3’s extremes rather than adding to them', () => {
    const line = twinFigureLine(spec({ heightCm: 155 }));
    expect(line).not.toContain('petite, ');
    expect(line.match(/petite/g)).toHaveLength(1);
    const tall = twinFigureLine(spec({ heightCm: 190, gender: 'man' }));
    expect(tall).not.toContain('tall and long-limbed');
    expect(tall.startsWith('a tall height for a man (190 cm), long-limbed, ')).toBe(true);
  });

  it('keeps the rest of v11’s line, his waist included', () => {
    const him = spec({ gender: 'man', heightCm: 178, stops: { ...spec().stops, waist: 1 } });
    expect(twinFigureLine(him)).toBe(
      `an average height for a man (178 cm), with balanced proportions, ${v11Line({ ...him, heightCm: null })}`,
    );
  });

  it('carries the band into the twin draw after her face, so her portrait leads', () => {
    const s = spec({ heightCm: 171 });
    const p = buildTwinPrompt(s);
    expect(twinDescriptor(s)).toContain(`She has ${twinFigureLine(s)}`);
    expect(p).toContain('a height a little above average for a woman (171 cm)');
    expect(p.indexOf('Reproduce her face exactly')).toBeLessThan(p.indexOf('171 cm'));
  });

  it('reaches the render’s figure line as twinFigureLine wrote it', () => {
    const figure = twinFigureLine(spec({ heightCm: 160 }));
    const p = buildRenderPrompt('woman', [{ name: 'Black tee', hasImage: false }], {
      face: true,
      figure,
    });
    expect(p).toContain(`Her figure, as IMAGE 1 shows it: ${figure}`);
  });
});

describe('avatar v13 — the photograph leads, the name identifies', () => {
  const pant = {
    name: 'Black elasticated lounge pant',
    category: 'Bottoms',
    color: 'Black',
    brand: 'CAMILLA AND MARC',
    hasImage: true,
  };
  const tee = { name: 'White tee', category: 'Tops', color: 'white', hasImage: false };
  const twin = { face: true, figure: 'a slim frame.' };
  const anchor = { face: true, figure: '' };
  const LEADS =
    '— take ONLY this garment from that photograph, whoever wears it and whatever else it shows. The photograph decides its cut, length, hem, fabric and colour; its name only says which garment it is. Never draw a generic version of it.';

  it('rewrites a photographed piece’s line on the render and the frame redraw', () => {
    for (const p of [
      buildRenderPrompt('woman', [pant, tee], twin),
      buildFrameRenderPrompt('woman', [pant, tee], null, anchor),
    ]) {
      expect(p).toContain(
        `the Black elasticated lounge pant (Black Bottoms by CAMILLA AND MARC) ${LEADS}`,
      );
      expect(p).not.toContain('true colour, cut, silhouette');
      expect(p).toContain('- the White tee (white Tops).');
    }
  });

  it('keeps the shape, detail and worn note after it', () => {
    const p = buildRenderPrompt(
      'woman',
      [{ ...pant, shape: ['Wide leg'], detail: 'Raw hem', styled: 'cuffs rolled' }],
      twin,
    );
    expect(p).toContain(`${LEADS} Its shape: Wide leg.`);
    expect(p).toContain('How it is worn in this look: cuffs rolled.');
  });

  it('is v11 byte for byte when no piece has a photograph', () => {
    expect(buildRenderPrompt('woman', [tee], twin)).toBe(v11Render('woman', [tee], twin));
    expect(buildFrameRenderPrompt('woman', [tee], null, anchor)).toBe(
      v11Frame('woman', [tee], null, anchor),
    );
  });
});
