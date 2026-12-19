import { detailOf } from '@robes/core';

// How the image prompts describe a look's garments (testing 19–21 Nov, a tester's looks): which
// layer goes over which, what to take from a photograph of her wearing a piece, and the shape
// that makes a piece what it is. Shared by the frame (style-piece) and the redraw (avatar).

// A top worn open over another top: the one second top a look may carry. A jumper or a knit is a
// top in its own right, never a layer over another (21 Nov: a raglan tee drawn cropped over a
// turtleneck). "Vest" is left out: in British English it is the undershirt.
const TOP_LAYER =
  /\b(cardigans?|overshirts?|shackets?|shirt[- ]jackets?|waistcoats?|gilets?|kimonos?)\b/i;

export function isTopLayer(name: string, categoryL2?: string | null): boolean {
  return TOP_LAYER.test(name) || TOP_LAYER.test(categoryL2 ?? '');
}

export interface Garment {
  name: string;
  category?: string | null;
  // What defines it, read from her photograph (silhouette_fit): "Strong shoulder", "Longline".
  shape?: readonly string[] | null;
  // Its one defining detail (wardrobe-analyse v6, or her own words for it): the feature without
  // which a drawing of it goes flat. Rides the garment line from style-piece v12 and avatar v8.
  detail?: string | null;
  // True when the photograph sent is her own photo of her own piece, whose name, shape and detail
  // are Robes' read of it (avatar v16, style-piece v15). A seeded or Shop piece's name is the
  // brand's, and a piece found in her outfit photo was read on her body: those keep their words.
  ownPhoto?: boolean;
  // Where its hem falls, as she set it on the piece, in the drawing's words ("ankle-length, the
  // hem at the ankle"; @robes/core drawnLength). Hers, so it outranks the photograph (avatar v17,
  // style-piece v16).
  length?: string | null;
  // How it is worn in this look ("untucked", "thrown over the shoulders"), as a look's styling
  // holds it. Rides a frame's garment line last from style-piece v17, as avatar v10 says it.
  styled?: string | null;
}

const UNDER = new Set(['Tops', 'Dresses']);

// A piece whose category says nothing of what it is: none at all, or "Other", where a pasted
// link's piece sits until its photo is read (Eimear, 15 Dec 2026: a leather jacket, a jumper and
// jeans all "Other", so no layers were named and her legs were called bare). Its name decides.
const unsorted = (p: Pick<Garment, 'category'>) => !p.category || p.category === 'Other';

// How close to the skin a top or dress sits among the others, by the garment its name ends on
// ("turtleneck top" is a top, "polo sweatshirt" a sweatshirt, "knit camisole" a camisole). The
// rack's order said nothing of it (Liberty, 18 Dec 2026: her navy sweatshirt came first on the
// rack, so the striped shirt worn under it was drawn open over it).
const WEIGHT_NOUN =
  /\b(camis(?:oles?)?|tanks?|bodysuits?|bralettes?|tees?|t-shirts?|turtlenecks?|roll[- ]necks?|polo[- ]necks?|vests?|tops?|shirts?|blouses?|dress(?:es)?|jumpers?|sweaters?|sweatshirts?|hoodies?|pullovers?|knits?)\b/gi;
const KNIT = /\b(knit\w*|wool|cashmere|merino|ribbed|cable|jumper|sweater)\b/i;

function weight(name: string): number {
  const noun = [...name.matchAll(WEIGHT_NOUN)].at(-1)?.[1]?.toLowerCase() ?? '';
  if (/^(jumper|sweater|sweatshirt|hoodie|pullover|knit)/.test(noun)) return 3;
  if (/^dress/.test(noun)) return 2;
  if (/^(shirt|blouse)/.test(noun)) return 1;
  // A knit top or a knit vest (a sweater vest) sits over a shirt; a plain one under it. A camisole
  // stays next to the skin, knit or not.
  if (/^(top|vest)/.test(noun)) return KNIT.test(name) ? 3 : 0;
  if (noun) return 0;
  return 1;
}

// The tops and dresses from the skin out: fine layers, then shirts, then dresses, then knits.
// Pieces of the same weight keep the rack's order.
function byWeight<P extends Pick<Garment, 'name'>>(pieces: readonly P[]): P[] {
  return pieces
    .map((p, i) => ({ p, i, w: weight(p.name) }))
    .sort((a, b) => a.w - b.w || a.i - b.i)
    .map((x) => x.p);
}

// The layers from the skin out, named in order, whenever a look has more than one: the model
// otherwise layers them as it likes and reshapes a garment to make them fit (21 Nov: a grey crew
// jumper drawn as a V-neck over a polo neck). '' for a look of one layer.
export function layersLine(pieces: readonly Garment[]): string {
  const under = pieces.filter((p) =>
    unsorted(p) ? coversTorso(p) : UNDER.has(p.category ?? '') && !isTopLayer(p.name),
  );
  const mid = pieces.filter((p) => (p.category === 'Tops' || unsorted(p)) && isTopLayer(p.name));
  const outer = pieces.filter(
    (p) =>
      p.category === 'Outerwear' || (unsorted(p) && OUTER_NAME.test(p.name) && !isTopLayer(p.name)),
  );
  const order = [...byWeight(under), ...mid, ...outer];
  if (order.length < 2) return '';
  const the = (p: Garment) => `the ${p.name.slice(0, 120)}`;
  const [first, ...rest] = order;
  const over = rest.map((p, i) =>
    i === rest.length - 1 && outer.includes(p)
      ? `then ${the(p)} as the outer layer`
      : `then ${the(p)} over it`,
  );
  return `LAYERS, from the skin out: ${the(first as Garment)}, ${over.join(', ')} — each layer clearly visible where it shows, never left out, and no garment reshaped to make them fit (keep every neckline, collar and length as it is).`;
}

// A coat, jacket or open top layer with nothing listed under it (9 Dec 2026): asked to show bare
// skin where it opens, Gemini refused to draw her (eight "Couldn't dress her" that day, every one
// outerwear with no top) or invented a shirt and blended it into the coat. A piece drawn from words
// alone may carry no category, so its name decides.
const OUTER_NAME = /\b(coats?|jackets?|blazers?|trench(es)?|parkas?|puffers?|anoraks?|macs?)\b/i;
const COVER_NAME =
  /\b(tops?|tees?|t-shirts?|shirts?|blouses?|jumpers?|sweaters?|sweatshirts?|hoodies?|knits?|polos?|turtlenecks?|camis(oles)?|tanks?|bodysuits?|corsets?|bustiers?|dress(es)?|(night)?gowns?|nightdress(es)?|jumpsuits?|playsuits?|swimsuits?|bikinis?)\b/i;

function isOpenLayer(p: Pick<Garment, 'name' | 'category'>): boolean {
  if (p.category === 'Outerwear') return true;
  if (p.category === 'Tops') return isTopLayer(p.name);
  return unsorted(p) && (OUTER_NAME.test(p.name) || isTopLayer(p.name));
}

function coversTorso(p: Pick<Garment, 'name' | 'category'>): boolean {
  if (p.category === 'Tops') return !isTopLayer(p.name);
  if (p.category === 'Dresses' || p.category === 'Swimwear') return true;
  return unsorted(p) && COVER_NAME.test(p.name) && !OUTER_NAME.test(p.name) && !isTopLayer(p.name);
}

// The open layers worn with nothing under them; [] when a top, dress or swimsuit is on the look.
export function bareUnderLayers<P extends Pick<Garment, 'name' | 'category'>>(
  pieces: readonly P[],
): P[] {
  if (pieces.some(coversTorso)) return [];
  return pieces.filter(isOpenLayer);
}

// Nothing on the look covers her legs (Annie, 10 Dec 2026): a jacket on its own, or with shoes, was
// drawn over invented jeans, leggings or leather trousers. She keeps the plain shorts of her
// reference portrait instead. A piece drawn from words alone may carry no category, so its name
// decides.
const LEGS_NAME =
  /\b(trousers?|pants?|jeans?|skirts?|shorts|leggings|joggers|chinos|culottes|dress(es)?|(night)?gowns?|nightdress(es)?|jumpsuits?|playsuits?|swimsuits?|bikinis?)\b/i;
const LEGS = new Set(['Bottoms', 'Dresses', 'Swimwear']);

export function legsBare(pieces: readonly Pick<Garment, 'name' | 'category'>[]): boolean {
  return !pieces.some((p) => LEGS.has(p.category ?? '') || (unsorted(p) && LEGS_NAME.test(p.name)));
}

const SHAPE_WORD = /^[\p{L}\p{N}][\p{L}\p{N} '’-]{0,29}$/u;

// What a piece's photograph read says of its shape, cleaned: at most four short descriptors.
export function shapeWords(shape: readonly string[] | null | undefined): string[] {
  return (shape ?? [])
    .map((s) => String(s).replace(/\s+/g, ' ').trim())
    .filter((s) => SHAPE_WORD.test(s))
    .slice(0, 4);
}

const FAITHFUL =
  '— reproduce this exact garment faithfully: its true colour, cut, fabric and details.';
const FROM_PHOTO =
  '— take ONLY this garment from that photograph, whoever wears it and whatever else it shows, and reproduce it faithfully: its true colour, cut, silhouette, fabric and details, never a generic version of it.';

// From avatar v13 and style-piece v14 (a tester's look, Dec 2026): her "Black elasticated lounge
// pant", a generic name the old app gave it, was drawn as cuffed sweatpants though its photograph
// was sent: the name steered the cut. Where a photo is sent, the photograph decides what the piece
// looks like and its name only says which piece it is. A piece drawn from words alone keeps its
// line.
const PHOTO_LEADS =
  '— take ONLY this garment from that photograph, whoever wears it and whatever else it shows. The photograph decides its cut, length, hem, fabric and colour; its name only says which garment it is. Never draw a generic version of it.';

// A dressed prompt's photographed garment lines, rewritten so the photograph leads.
export function photoLeads(prompt: string): string {
  return prompt.replaceAll(FROM_PHOTO, PHOTO_LEADS);
}

// The garment list's lines: the first line of each piece, in order. They come before anything she
// wrote (her picture note goes at the end), so a note cannot pass for a garment.
function garmentLines(lines: readonly string[], n: number): number[] {
  const at = lines.flatMap((l, i) => (l.startsWith('- ') ? [i] : [])).slice(0, n);
  if (at.length !== n) throw new Error('garments: the garment list moved');
  return at;
}

// The garments of an image prompt, described for this look: each photographed piece is taken
// alone from its photograph (her pieces are often photographed on her, with the rest of an
// outfit), each piece names its shape when its read has one, and the layers are named in order
// straight after the list. Throws when the list and the pieces disagree, so a moved list fails
// its tests instead of describing the wrong garment.
export function dressGarments(prompt: string, pieces: readonly Garment[]): string {
  if (pieces.length === 0) return prompt;
  const lines = prompt.split('\n');
  const at = garmentLines(lines, pieces.length);
  pieces.forEach((p, k) => {
    const i = at[k] as number;
    let line = (lines[i] as string).replace(FAITHFUL, FROM_PHOTO);
    const shape = shapeWords(p.shape);
    if (shape.length) line = `${line} Its shape: ${shape.join(', ')}.`;
    const detail = detailOf(p.detail);
    if (detail)
      line = `${line} Its defining detail: ${detail}. That is the point of this piece: draw it unmistakably, never softened into a plain version.`;
    lines[i] = line;
  });
  const layers = layersLine(pieces);
  if (layers) lines.splice((at[at.length - 1] as number) + 1, 0, layers);
  return lines.join('\n');
}

// From avatar v16 and style-piece v15 (Jenny, 7 Dec 2026): her ribbed turtleneck was read
// "Cropped" and drawn with her midriff out, her velvet jacket was named "cropped" and drawn so,
// and her ankle-length satin skirt was named "midi" and drawn mid-calf. All three were
// photographed on a hanger, where the read cannot see where a hem falls on a body, and their
// photographs were sent: the drawing should have taken each length from them, but the name, the
// shape words and the defining detail ("draw it unmistakably") said otherwise. Where her own photo
// of her piece rides along (`ownPhoto`), its length is the photograph's alone: these words leave
// its name, shape and detail. "Mini" stays: a hanger shows plainly that a piece is short. Shoes,
// bags and accessories keep their words ("mid-calf" boots, a "maxi" bag).
const LENGTH_WORD =
  /\b(?:cropped|crop|midi|maxi|long-?line|(?:full|floor|ankle|knee|mid|calf|tea|hip|waist)[- ]length|ankle[- ]grazing|mid[- ]calf)(?:[- ]length)?\b/gi;
const KEEPS_LENGTH = /^(shoes|bags|accessories|jewell?ery)$/i;

function withoutLength(s: string): string {
  const out = s
    .replace(LENGTH_WORD, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:-]+|[\s,;:-]+$/g, '');
  return out ? out.charAt(0).toUpperCase() + out.slice(1) : '';
}

// Each garment drawn from her own photo of it, with the length words taken out of its name, shape
// and detail; a name that would be left empty keeps its words. Every other piece is unchanged.
export function photoDecidesLength<
  T extends Garment & { hasImage: boolean; category?: string | null },
>(pieces: readonly T[]): T[] {
  return pieces.map((p) => {
    if (!p.hasImage || !p.ownPhoto || KEEPS_LENGTH.test(p.category ?? '')) return p;
    const name = withoutLength(p.name) || p.name;
    const shape = p.shape ? p.shape.map(withoutLength).filter(Boolean) : p.shape;
    const detail = p.detail ? withoutLength(p.detail) || null : p.detail;
    return { ...p, name, shape, detail };
  });
}

// From avatar v17 and style-piece v16 (plan 2026-12-08-piece-length): her own length for a piece
// rides its garment line as a fact. A hanger photo cannot show where a hem falls on her, and the
// drawing guessed (Jenny, 7 Dec 2026: an ankle-length skirt drawn mid-calf).
const LENGTH_TEXT = /^[\p{L}\p{N} ,'’-]{1,80}$/u;

export function withLengths(prompt: string, pieces: readonly Garment[]): string {
  const said = pieces.map((p) => (p.length && LENGTH_TEXT.test(p.length) ? p.length : null));
  if (!said.some(Boolean)) return prompt;
  const lines = prompt.split('\n');
  const at = garmentLines(lines, pieces.length);
  said.forEach((length, k) => {
    if (!length) return;
    const i = at[k] as number;
    lines[i] =
      `${lines[i]} Its length, as she set it: ${length}. That is true, whatever its photograph seems to show.`;
  });
  return lines.join('\n');
}

// From style-piece v17 (Liberty, 15 Dec 2026): how a piece is worn, said last on its garment line
// in avatar v10's words (`wornLine`), so it overrides how its photograph shows it worn. A suggestion's frame
// read the styling into its key but never said it, so a stylist's "over the shoulders" was drawn
// as the photograph showed the jumper.
const WORN_MAX = 120;

export function withWorn(prompt: string, pieces: readonly Garment[]): string {
  const said = pieces.map((p) =>
    String(p.styled ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, WORN_MAX),
  );
  if (!said.some(Boolean)) return prompt;
  const lines = prompt.split('\n');
  const at = garmentLines(lines, pieces.length);
  said.forEach((worn, k) => {
    if (!worn) return;
    const i = at[k] as number;
    lines[i] =
      `${lines[i]} How it is worn in this look: ${worn}. This overrides how it is worn in its photograph: whatever that photograph shows (tucked in or left out, buttoned or open, sleeves rolled or down), draw it worn this way.`;
  });
  return lines.join('\n');
}
