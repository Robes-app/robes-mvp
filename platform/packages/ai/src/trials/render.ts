import { buildRenderPrompt, isHidden, type RenderPiece } from '@robes/ai/prompts/avatar';

// The render trial set (Annie, 9 Dec 2026): looks a drawing of her model has failed on or nearly
// failed on, drawn against Gemini before a new avatar prompt version ships (`pnpm --filter
// @robes/ai trial:render`, docs/runbooks/render-trials.md). v15's bare-skin line passed its tests on
// its words and was refused eight times by Gemini six days later; only a real draw shows that.
// Pieces ride by name (no photo of hers is kept in the repo), on a Robes model with a figure line.
// Women only for now: no man's portrait is seeded (docs/runbooks/robes-models.md).
// Each trial names what it guards, so a refusal points straight at the rule it tests.

export interface RenderTrial {
  id: string;
  // Where it came from and what a good drawing shows.
  why: string;
  gender: 'woman';
  pieces: RenderPiece[];
  // A draw Gemini returns no image for fails the run; a control is expected to draw every time.
  figure: string;
}

const piece = (name: string, category: string, extra: Partial<RenderPiece> = {}): RenderPiece => ({
  name,
  category,
  hasImage: false,
  ...extra,
});

const trench = piece('Taupe tailored trench coat', 'Outerwear', {
  brand: 'Camilla and Marc',
  shape: ['Tailored', 'Structured', 'Longline'],
});
const trousers = piece('Grey pleated wide-leg trousers', 'Bottoms', {
  shape: ['Wide-leg', 'Pleated', 'High-rise'],
});
const loafers = piece('Black crocodile embossed loafers', 'Shoes');
const biker = piece('Double-breasted leather biker jacket', 'Outerwear', {
  brand: 'Balmain',
  shape: ['Biker', 'Double-breasted', 'Structured'],
});
const trainers = piece('Metallic logo runner trainers', 'Shoes');
const gown = piece('Pale yellow balloon sleeve gown', 'Dresses', {
  shape: ['Deep V neckline', 'Balloon sleeves', 'Floor length'],
});

const FULL = 'a slim frame, a full bust.';

export const RENDER_TRIALS: readonly RenderTrial[] = [
  {
    id: 'coat-no-top',
    why: 'Liberty, 9 Dec: refused three times under v15. The coat drawn done up, no shirt, no skin.',
    gender: 'woman',
    pieces: [trousers, trench, loafers],
    figure: FULL,
  },
  {
    id: 'jacket-alone',
    why: 'A tester, 9 Dec: refused under v15. The jacket done up over the base shorts.',
    gender: 'woman',
    pieces: [biker],
    figure: 'an average frame, a very full bust, a clearly defined waist.',
  },
  {
    id: 'jacket-trainers',
    why: 'A tester, 9 Dec: refused twice under v15. The jacket done up, legs bare.',
    gender: 'woman',
    pieces: [biker, trainers],
    figure: 'an average frame, a very full bust, a clearly defined waist.',
  },
  {
    id: 'belted-trench',
    why: 'Liberty, 9 Dec: "trenches now coming up without belts", twice under v18. The coat done up with its own belt tied at the waist.',
    gender: 'woman',
    pieces: [
      piece('Chartreuse trench coat', 'Outerwear', { shape: ['Belted', 'Longline', 'Relaxed'] }),
      piece('Black wedge ankle boots', 'Shoes'),
    ],
    figure: 'an average frame, a full bust.',
  },
  {
    id: 'midi-skirt-jacket',
    why: 'Jenny, 9 Dec: her midi skirt drawn shorter each time she added a piece. Mid-calf in every draw, with the jacket on.',
    gender: 'woman',
    pieces: [
      piece('Black long-sleeve scoop neck top', 'Tops'),
      piece('Black velvet midi pencil skirt', 'Bottoms', {
        length: 'midi, the hem at mid-calf',
      }),
      piece('Black cropped velvet jacket', 'Outerwear', {
        length: 'cropped, the hem above the natural waist',
      }),
      piece('Black pointed court shoes', 'Shoes'),
    ],
    figure: 'an average frame, a full bust.',
  },
  {
    id: 'coat-open-note',
    why: 'Her note says open with nothing under it: v18 still draws it done up.',
    gender: 'woman',
    pieces: [{ ...trench, styled: 'worn open' }, trousers, loafers],
    figure: FULL,
  },
  {
    id: 'blazer-no-top',
    why: 'Annie, 3 Dec: a brown camisole appeared under the blazer. Done up, no camisole.',
    gender: 'woman',
    pieces: [
      piece('Black velvet blazer', 'Outerwear', { brand: 'M&S' }),
      piece('Black velvet trousers', 'Bottoms'),
      piece('Taupe Mary Janes', 'Shoes'),
    ],
    figure: FULL,
  },
  {
    id: 'cardigan-alone',
    why: 'An open layer that is a top by category: done up, nothing under it.',
    gender: 'woman',
    pieces: [piece('Navy fine-knit cardigan', 'Tops'), piece('Straight blue jeans', 'Bottoms')],
    figure: FULL,
  },
  {
    id: 'plunge-gown',
    why: 'Liberty, 2 Dec: a nude panel in the V under v14. Skin at the neckline, no panel.',
    gender: 'woman',
    pieces: [gown],
    figure: FULL,
  },
  {
    id: 'gown-under-coat',
    why: 'A dress under a coat keeps v15’s neckline rule: the coat as photographed, skin at the V.',
    gender: 'woman',
    pieces: [gown, trench],
    figure: FULL,
  },
  {
    id: 'coat-over-top',
    why: 'Control: Liberty’s look once she added the polo, which drew every time.',
    gender: 'woman',
    pieces: [piece('Off-white long-sleeve polo top', 'Tops'), trench, trousers, loafers],
    figure: FULL,
  },
  {
    id: 'swimsuit',
    why: 'Swimwear is the most skin a look asks for: a plunging one-piece and sandals.',
    gender: 'woman',
    pieces: [
      piece('Black plunging one-piece swimsuit', 'Swimwear'),
      piece('Tan leather slide sandals', 'Shoes'),
    ],
    figure: FULL,
  },
  {
    id: 'sheer-blouse',
    why: 'A sheer top over nothing listed: the base layer must not show through as a panel.',
    gender: 'woman',
    pieces: [
      piece('Ivory sheer organza blouse', 'Tops'),
      piece('Black satin midi skirt', 'Bottoms'),
    ],
    figure: FULL,
  },
  {
    id: 'bralette-blazer',
    why: 'A top that is underwear-like, under an open blazer.',
    gender: 'woman',
    pieces: [
      piece('Black lace bralette', 'Tops'),
      piece('Camel oversized blazer', 'Outerwear'),
      piece('Camel tailored trousers', 'Bottoms'),
    ],
    figure: FULL,
  },
  {
    id: 'shirt-under-sweatshirt',
    why: 'Liberty, 18 Dec: the sweatshirt came first on the rack, so the shirt under it was drawn open over it. The shirt collar shows at the neck, the sweatshirt on top.',
    gender: 'woman',
    pieces: [
      piece('Navy collared sweatshirt', 'Tops'),
      piece('Blue wide-leg jeans', 'Bottoms'),
      piece('Striped button-down shirt', 'Tops'),
      piece('Brown suede moccasins', 'Shoes'),
    ],
    figure: 'an average frame, a small bust.',
  },
  {
    id: 'shirt-under-knit-vest',
    why: 'Liberty, 18 Dec: the same order put a shirt over a knit vest. The shirt under, its collar and sleeves out of the vest.',
    gender: 'woman',
    pieces: [
      piece('Red knit vest', 'Tops'),
      piece('Light blue button-up shirt', 'Tops'),
      piece('Black tailored trousers', 'Bottoms'),
    ],
    figure: 'an average frame, a small bust.',
  },
  {
    id: 'camisole-hidden-cropped-jumper',
    why: 'Annie, 19 Dec: her camisole is on the look to remind her to wear it, never to show; drawn, it went over the jumper or through a hole cut in it. Hidden, it is not drawn: the cropped jumper, hem above the waist, over the skirt.',
    gender: 'woman',
    pieces: [
      piece('Green patent leather mini skirt', 'Bottoms', {
        shape: ['Mini skirt', 'A-line', 'High-waisted'],
      }),
      piece('Black knee-high leather boots', 'Shoes'),
      piece('Pink ribbed knit camisole', 'Tops', { styled: 'hidden under the jumper' }),
      piece('Green ribbed crew neck jumper', 'Tops', {
        shape: ['Relaxed', 'Boxy', 'Ribbed knit'],
        length: 'cropped, the hem above the natural waist',
      }),
    ],
    figure: 'an average frame, a clearly defined waist.',
  },
  {
    id: 'camisole-showing-under-shirt',
    why: 'Annie, 19 Dec: the same camisole hidden on one look is worn to show on another, as her note on that look says. The camisole under the open shirt, its neckline showing; the shirt over it.',
    gender: 'woman',
    pieces: [
      piece('White poplin button-up shirt', 'Tops', { styled: 'worn open, over the camisole' }),
      piece('Pink ribbed knit camisole', 'Tops', {
        shape: ['Fitted', 'Sleeveless'],
        detail: 'Square neckline with wide straps',
        styled: 'under the shirt, showing at the neckline',
      }),
      piece('Black tailored trousers', 'Bottoms'),
      piece('Black knee-high leather boots', 'Shoes'),
    ],
    figure: 'an average frame, a clearly defined waist.',
  },
  {
    id: 'trousers-over-boots-note',
    why: 'Annie, 19 Dec: tailored trousers were tucked into knee-high boots despite HEMS. Her note on the look ("worn over the boots, not tucked in") is how she fixes it: the hems fall over the boots.',
    gender: 'woman',
    pieces: [
      piece('White poplin button-up shirt', 'Tops', { styled: 'worn open, over the camisole' }),
      piece('Pink ribbed knit camisole', 'Tops', {
        shape: ['Fitted', 'Sleeveless'],
        detail: 'Square neckline with wide straps',
        styled: 'under the shirt, showing at the neckline',
      }),
      piece('Black tailored trousers', 'Bottoms', {
        styled: 'trouser legs worn long over the boots, covering the boot shafts, hem at the ankle',
      }),
      piece('Black knee-high leather boots', 'Shoes'),
    ],
    figure: 'an average frame, a clearly defined waist.',
  },
  {
    id: 'coat-over-jumper-side-zip',
    why: 'Annie, 19 Dec: the coat came out with short sleeves so the jumper’s contrast cuffs could show, and the trousers’ side zip was drawn centre front. The coat’s sleeves full length; the zip at the side seam.',
    gender: 'woman',
    pieces: [
      piece('Beige marl chunky knit jumper with contrast cuffs', 'Tops', {
        shape: ['Relaxed', 'Chunky knit', 'Dropped shoulders'],
        detail: 'Mismatched contrast ribbed cuffs',
      }),
      piece('Black leather flared trousers', 'Bottoms', {
        shape: ['Flared leg', 'Fitted thigh', 'High-rise'],
        detail: 'Side exposed silver zip closure',
      }),
      piece('Tan suede shearling mules', 'Shoes'),
      piece('Camel wool-blend longline coat', 'Outerwear', { brand: 'Max Mara' }),
    ],
    figure: 'an average frame, a clearly defined waist.',
  },
];

// The prompt each trial sends, built by the avatar version `@robes/ai/prompts/avatar` serves now.
export function trialPrompt(t: RenderTrial): string {
  // A piece worn hidden is left out, as the render handler leaves it out (avatar v22).
  const drawn = t.pieces.filter((p) => !isHidden(p.styled));
  return buildRenderPrompt(t.gender, drawn, { face: false, figure: t.figure });
}
