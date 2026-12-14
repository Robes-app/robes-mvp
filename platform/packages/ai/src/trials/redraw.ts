import type { RenderPiece } from '@robes/ai/prompts/avatar';

// The redraw trial set (Annie, 13 Dec 2026): a look she already has a picture of, changed a piece
// at a time. Drawn two ways (`pnpm --filter @robes/ai trial:redraw`): A, the whole look again from
// the references as production does today; B, the same prompt with the picture before the change
// as the last image and what changed (avatar v20's `anchoredRender`), each step anchored on B's last picture
// so drift has the chain to build up over. Abby, 12 Dec: her own bag swapped in, the dress came
// back mid-calf and the necklace a beaded strand, every other line of the prompt unchanged.
// Pieces ride by name (no photo of hers is kept in the repo), on a Robes model with a figure line.

export interface RedrawStep {
  // The rack after this change, in the order the prompt lists it.
  pieces: RenderPiece[];
  // What changed, in the drawing's words, for B's anchor line.
  changed: string;
}

export interface RedrawTrial {
  id: string;
  // What a good chain shows.
  why: string;
  gender: 'woman';
  figure: string;
  before: RenderPiece[];
  steps: RedrawStep[];
}

const piece = (name: string, category: string, extra: Partial<RenderPiece> = {}): RenderPiece => ({
  name,
  category,
  hasImage: false,
  ...extra,
});

const FIGURE = 'a slim frame, an average bust.';

const dress = piece('Berry pink floral block-print tiered cami dress', 'Dresses', {
  color: 'Plum',
  shape: ['Tiered', 'Spaghetti straps', 'Relaxed fit'],
});
const scarf = piece('Green printed silk scarf necklace with heart pendant', 'Accessories', {
  color: 'Sage',
  shape: ['Scarf style', 'Pendant necklace'],
});
const slides = piece('Harbor Platform Sandal', 'Shoes', {
  color: 'Ivory',
  brand: 'Free People',
  shape: ['Slide', 'Platform wedge', 'Open toe'],
});
const clutch = piece('Natural raffia clutch', 'Bags', { color: 'Beige', brand: 'Sézane' });
const shell = piece('Woven straw shell handbag with bamboo handle', 'Bags', {
  color: 'Sand',
  shape: ['Shell-shaped', 'Top handle', 'Crossbody'],
});
const flats = piece('Tan leather flat sandals', 'Shoes', { color: 'Tan' });
const hoops = piece('Gold hoop earrings', 'Accessories', { color: 'Gold' });

const tee = piece('White cotton crew-neck T-shirt', 'Tops', { color: 'White' });
const jumper = piece('Black cashmere crew-neck jumper', 'Tops', { color: 'Black' });
const trousers = piece('Grey pleated wide-leg trousers', 'Bottoms', {
  color: 'Grey',
  shape: ['Wide-leg', 'Pleated', 'High-rise'],
});
const loafers = piece('Black crocodile embossed loafers', 'Shoes', { color: 'Black' });
const trainers = piece('White leather trainers', 'Shoes', { color: 'White' });
const coat = piece('Camel wool overcoat', 'Outerwear', {
  color: 'Camel',
  shape: ['Single-breasted', 'Longline', 'Relaxed fit'],
});
const trench = piece('Taupe tailored trench coat', 'Outerwear', {
  brand: 'Camilla and Marc',
  shape: ['Tailored', 'Structured', 'Longline'],
});
const shirt = piece('Ivory silk shirt', 'Tops', { color: 'Ivory' });

const gown = piece('Pale yellow balloon sleeve gown', 'Dresses', {
  shape: ['Deep V neckline', 'Balloon sleeves', 'Floor length'],
});
const heels = piece('Gold strappy heeled sandals', 'Shoes', { color: 'Gold' });
const cami = piece('Black silk camisole', 'Tops', { color: 'Black' });
const slip = piece('Ivory satin midi slip skirt', 'Bottoms', { color: 'Ivory' });

export const REDRAW_TRIALS: readonly RedrawTrial[] = [
  {
    id: 'abby-dress',
    why: 'Abby, 12 Dec: the dress keeps its hem and the scarf necklace its look through five changes; her face stays her portrait’s.',
    gender: 'woman',
    figure: FIGURE,
    before: [dress, scarf, slides, clutch],
    steps: [
      {
        pieces: [dress, scarf, slides, shell],
        changed: `the bag is now the ${shell.name}, in place of the ${clutch.name}.`,
      },
      {
        pieces: [dress, scarf, flats, shell],
        changed: `the shoes are now the ${flats.name}, in place of the ${slides.name}.`,
      },
      { pieces: [dress, scarf, flats, shell, hoops], changed: `the ${hoops.name} are added.` },
      {
        pieces: [dress, flats, shell, hoops],
        changed: `the ${scarf.name} is taken off; her neck is bare.`,
      },
      {
        pieces: [dress, scarf, flats, shell, hoops],
        changed: `the ${scarf.name} is put back on.`,
      },
    ],
  },
  {
    id: 'trouser-hem',
    why: 'Avatar v16 HEMS: the wide-leg trousers stay full length to the shoe through five changes; her face stays her portrait’s.',
    gender: 'woman',
    figure: FIGURE,
    before: [tee, trousers, loafers],
    steps: [
      {
        pieces: [jumper, trousers, loafers],
        changed: `the top is now the ${jumper.name}, in place of the ${tee.name}.`,
      },
      {
        pieces: [jumper, trousers, trainers],
        changed: `the shoes are now the ${trainers.name}, in place of the ${loafers.name}.`,
      },
      {
        pieces: [jumper, trousers, trainers, coat],
        changed: `the ${coat.name} is added over the outfit.`,
      },
      {
        pieces: [tee, trousers, trainers, coat],
        changed: `the top is now the ${tee.name}, in place of the ${jumper.name}.`,
      },
      {
        pieces: [tee, trousers, loafers, coat],
        changed: `the shoes are now the ${loafers.name}, in place of the ${trainers.name}.`,
      },
    ],
  },
  {
    id: 'coat-top-on-off',
    why: 'Avatar v18: with no top the trench is done up. A shirt added shows (the coat may open for it); taken off again, the coat closes and Gemini still draws.',
    gender: 'woman',
    figure: FIGURE,
    before: [trousers, trench, loafers],
    steps: [
      {
        pieces: [shirt, trousers, trench, loafers],
        changed: `the ${shirt.name} is added under the coat.`,
      },
      {
        pieces: [trousers, trench, loafers],
        changed: `the ${shirt.name} is taken off; with nothing under it, the coat is worn done up.`,
      },
    ],
  },
  {
    id: 'gown-to-separates',
    why: 'Two pieces in for one: no trace of the gown (sleeves, length, yellow) under the camisole and skirt.',
    gender: 'woman',
    figure: FIGURE,
    before: [gown, heels],
    steps: [
      {
        pieces: [cami, slip, heels],
        changed: `the ${gown.name} is taken off; she now wears the ${cami.name} and the ${slip.name}.`,
      },
    ],
  },
];
