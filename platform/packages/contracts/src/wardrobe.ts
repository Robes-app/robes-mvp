import { COLOUR_EXTRA_MAX, COLOUR_FAMILY_IDS, PATTERN_IDS, SHADE_IDS } from '@robes/core/colour';
import { TAGS_MAX } from '@robes/core/filters';
import { MATERIAL_IDS } from '@robes/core/material';
import { DETAIL_MAX, detailOf } from '@robes/core/taxonomy';
import { LENGTH_IDS } from '@robes/core/wardrobe';
import { LIBERTY_STATES } from '@robes/core/wardrobe-box';
import { z } from 'zod';
import { AssetRendition } from './media';

export const LEGACY_CATEGORY = z.enum([
  'Tops',
  'Bottoms',
  'Dresses',
  'Outerwear',
  'Shoes',
  'Bags',
  'Accessories',
  'Swimwear',
  'Other',
]);
export const SeasonBand = z.enum(['spring_summer', 'autumn_winter', 'year_round']);
// The four seasons (Felix rebuild D12); none is Year Round. The band is derived from them.
export const Season = z.enum(['spring', 'summer', 'autumn', 'winter']);
export type Season = z.infer<typeof Season>;
export const Seasons = z.array(Season).max(4);
// The colour model (@robes/core/colour): one shade, up to three more, and a print (null = plain).
export const ColourShade = z.enum(SHADE_IDS as [string, ...string[]]);
export const ColourFamily = z.enum(COLOUR_FAMILY_IDS as [string, ...string[]]);
export const Print = z.enum(PATTERN_IDS as [string, ...string[]]);
const colourFields = {
  colourShade: ColourShade.nullable(),
  colourExtra: z.array(ColourShade).max(COLOUR_EXTRA_MAX),
  print: Print.nullable(),
};
// The material model (@robes/core/material): one id, or null when not filed.
export const MaterialId = z.enum(MATERIAL_IDS as [string, ...string[]]);
// Read side: defaulted across version skew, so an older server's response still parses.
const colourOut = {
  colourShade: z.string().nullable().default(null),
  colourExtra: z.array(z.string()).default([]),
  print: z.string().nullable().default(null),
};
// Its own field beside the colour, defaulted the same way.
const materialOut = { material: z.string().nullable().default(null) };

export const PieceImage = z.object({
  assetId: z.uuid(),
  status: z.enum(['pending', 'ready', 'failed']),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  blurhash: z.string().nullable(),
  // Signed for the caller; empty until renditions exist.
  renditions: z.array(AssetRendition),
  // The piece cut out of this photograph, on a see-through ground (WebP), where one was made;
  // absent or null leaves the photograph as it is.
  cutout: z.url().nullable().optional(),
});
export type PieceImage = z.infer<typeof PieceImage>;

export const Piece = z.object({
  id: z.uuid(),
  label: z.string(),
  category: LEGACY_CATEGORY,
  categoryL2: z.string().nullable(),
  categoryL3: z.string().nullable(),
  color: z.string().nullable(),
  ...colourOut,
  ...materialOut,
  // Robes wasn't sure of the colour (light, a filter, a busy print): she checks it.
  colourCheck: z.boolean().default(false),
  // …and of the material: the row carries "Check" until she answers it.
  materialCheck: z.boolean().default(false),
  // …and of the brand, named from the design rather than a label it could read.
  brandCheck: z.boolean().default(false),
  brand: z.string().nullable(),
  notes: z.string().nullable(),
  // 'reading' while Robes reads the photo; 'failed' when no piece was found in it.
  status: z.enum(['reading', 'ready', 'failed']),
  // Its one defining detail ("Strong padded shoulder"): Robes reads it from her photograph and
  // she can put it in her own words; what a drawn look must keep. Defaulted across version skew.
  detail: z.string().nullable().default(null),
  // Where its hem falls, as she set it (plan 2026-12-08-piece-length); none until she does.
  // Defaulted across version skew.
  length: z.enum(LENGTH_IDS).nullable().default(null),
  heroPosition: z.number().int().min(1).max(10).nullable(),
  seasonBand: SeasonBand,
  // The seasons it is for (D12); the band above is derived from them. Defaulted across skew.
  seasons: Seasons.default([]),
  // What she wears it for: the styling signal a look generated from this piece reads.
  wearFor: z.array(z.string()).default([]),
  price: z.number().nullable(),
  currency: z.string().nullable(),
  size: z.string().nullable(),
  image: PieceImage.nullable(),
  // Times worn (the status line: "Worn 6×" / "Never worn"); defaulted across version skew.
  wearCount: z.number().int().min(0).default(0),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Piece = z.infer<typeof Piece>;

// What a piece's rows and field drawers read: a filed piece, or Review's draft of one not yet
// filed (whose season stays unset until she answers it).
export type PieceValues = Pick<
  Piece,
  | 'label'
  | 'brand'
  | 'notes'
  | 'categoryL2'
  | 'categoryL3'
  | 'colourShade'
  | 'colourExtra'
  | 'print'
  | 'material'
  | 'wearFor'
  | 'size'
  | 'price'
  | 'currency'
> & { seasonBand: z.infer<typeof SeasonBand> | null };

export const PieceParams = z.object({ id: z.uuid() });

// Change photo: an asset she uploaded (kind `wardrobe`) becomes the piece's photograph.
export const PiecePhotoInput = z.object({ assetId: z.uuid() });
export type PiecePhotoInput = z.infer<typeof PiecePhotoInput>;

// Rotate: her photograph turned clockwise by a quarter, a half or three quarters. The rotate
// disc sends 90 a tap, and the taps made while one is on its way together.
export const PieceRotateInput = z.object({
  degrees: z.union([z.literal(90), z.literal(180), z.literal(270)]),
});
export type PieceRotateInput = z.infer<typeof PieceRotateInput>;
// The turned photograph on its way: the piece takes it once it has rendered, a few seconds on,
// and until then keeps the one she turned.
export const PieceRotateOutput = z.object({ assetId: z.uuid() });
export type PieceRotateOutput = z.infer<typeof PieceRotateOutput>;

// A piece's own record: the days it was on her, and the look she wore it in. A wear is
// immutable, so these rows keep saying what was worn after the look moves on.
export const PieceWear = z.object({
  id: z.uuid(),
  wornOn: z.iso.date(),
  lookId: z.uuid().nullable(),
  lookName: z.string().nullable(),
});
export type PieceWear = z.infer<typeof PieceWear>;
export const PieceWearPage = z.object({
  items: z.array(PieceWear),
  // Wears counted before Robes kept the dates (the count the piece carries, minus these rows).
  undated: z.number().int().min(0).default(0),
});
export type PieceWearPage = z.infer<typeof PieceWearPage>;

// A query-string value that may repeat (`?seasons=autumn&seasons=winter`): one arrives as a string,
// several as an array; either becomes a list.
const many = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (v) => (v === undefined ? undefined : Array.isArray(v) ? v : [v]),
    z.array(item).max(16).optional(),
  );

// The wardrobe's filters (Front Door PRD rev 3 §7.1a): every section multi-select, values OR'd
// within a section and AND'd across. `seasonBand` and `colourFamily` stay for installed builds.
const pieceFilters = {
  category: LEGACY_CATEGORY.optional(),
  categoryL2: z.string().max(60).optional(),
  seasonBand: SeasonBand.optional(),
  // The four seasons and Year round (`year_round`), which an untagged piece answers (D12).
  seasons: many(z.enum(['spring', 'summer', 'autumn', 'winter', 'year_round'])),
  colourFamily: ColourFamily.optional(),
  colourFamilies: many(ColourFamily),
  // What she wears it for (one or several of her wear_for tags), and the brand on the label.
  wearFor: many(z.string().trim().min(1).max(40)),
  brand: z.string().trim().min(1).max(80).optional(),
  // Her words in the search field (Robes MVP 3b): a piece whose name, brand or category holds them.
  q: z.string().trim().min(1).max(80).optional(),
};

export const ListPiecesInput = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(60),
  cursor: z.string().max(200).optional(),
  ...pieceFilters,
});
export type ListPiecesInput = z.infer<typeof ListPiecesInput>;

// The summary takes the same filters, so the category chips count what the sheet left (§7.1).
export const WardrobeSummaryInput = z.object(pieceFilters);
export type WardrobeSummaryInput = z.infer<typeof WardrobeSummaryInput>;

export const PiecePage = z.object({
  items: z.array(Piece),
  nextCursor: z.string().nullable(),
  // Every piece matching the same filters (the count row), not just this page.
  total: z.number().int().min(0).default(0),
});
export type PiecePage = z.infer<typeof PiecePage>;

const editable = {
  label: z.string().trim().min(1).max(120),
  categoryL2: z.string().max(60).nullable(),
  categoryL3: z.string().max(60).nullable(),
  color: z.string().max(60).nullable(),
  ...colourFields,
  material: MaterialId.nullable(),
  brand: z.string().trim().max(80).nullable(),
  notes: z.string().trim().max(1000).nullable(),
  // Either spelling of the season: `seasons` wins when both are sent; a band alone (an older
  // client) still lands, and the database spells it as seasons.
  seasonBand: SeasonBand,
  seasons: Seasons,
  // Her tags on the piece, as many as she likes (TAGS_MAX bounds a request).
  wearFor: z.array(z.string().trim().min(1).max(40)).max(TAGS_MAX),
  price: z.number().min(0).max(10_000_000).nullable(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullable(),
  size: z.string().trim().max(40).nullable(),
};

export const CreatePieceInput = z.object(editable).partial().extend({
  label: editable.label,
  imageAssetId: z.uuid().optional(),
});
export type CreatePieceInput = z.infer<typeof CreatePieceInput>;

export const UpdatePieceInput = z
  .object({
    ...editable,
    heroPosition: z.number().int().min(1).max(10).nullable(),
    // The star: on takes the Hero Rack's first free place (409 when all ten are taken).
    hero: z.boolean(),
    // Her words for the piece's defining detail; null or '' clears it, and Robes never refills
    // one she has answered. A short plain phrase, as it rides into the drawing prompts.
    detail: z
      .string()
      .trim()
      .max(DETAIL_MAX)
      .refine((v) => v === '' || detailOf(v) !== null)
      .nullable(),
    // Her length for the piece, one of its family's (`lengthChoicesOf`); null clears it.
    length: z.enum(LENGTH_IDS).nullable(),
  })
  .partial();
export type UpdatePieceInput = z.infer<typeof UpdatePieceInput>;

// Batch capture (UX-17/18): N uploaded photos → N pieces reading + one analyse job each.
export const BatchPiecesInput = z.object({ assetIds: z.array(z.uuid()).min(1).max(30) });
export const BatchPiecesOutput = z.object({
  pieces: z.array(Piece),
  jobs: z.array(z.object({ pieceId: z.uuid(), jobId: z.uuid() })),
});
export type BatchPiecesOutput = z.infer<typeof BatchPiecesOutput>;

export const Deleted = z.object({ ok: z.literal(true) });

// Wishlist (M3 task 8): pieces she wants; "I bought this" promotes one into the wardrobe.
export const Wish = z.object({
  id: z.uuid(),
  label: z.string(),
  category: LEGACY_CATEGORY,
  categoryL2: z.string().nullable(),
  categoryL3: z.string().nullable(),
  color: z.string().nullable(),
  ...colourOut,
  ...materialOut,
  brand: z.string().nullable(),
  note: z.string().nullable(),
  price: z.number().nullable(),
  currency: z.string().nullable(),
  size: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  sourceLabel: z.string().nullable(),
  image: PieceImage.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Wish = z.infer<typeof Wish>;

export const WishParams = z.object({ id: z.uuid() });

export const ListWishesInput = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(60),
  cursor: z.string().max(200).optional(),
});
export type ListWishesInput = z.infer<typeof ListWishesInput>;

export const WishPage = z.object({ items: z.array(Wish), nextCursor: z.string().nullable() });
export type WishPage = z.infer<typeof WishPage>;

const wishEditable = {
  label: editable.label,
  categoryL2: editable.categoryL2,
  categoryL3: editable.categoryL3,
  color: editable.color,
  colourShade: editable.colourShade,
  colourExtra: editable.colourExtra,
  print: editable.print,
  material: editable.material,
  brand: editable.brand,
  note: editable.notes,
  price: editable.price,
  currency: editable.currency,
  size: editable.size,
  // Stored for her reference only; Robes never fetches it from here (link import is SEC-40).
  sourceUrl: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    .nullable(),
  sourceLabel: z.string().trim().max(120).nullable(),
};

export const CreateWishInput = z.object(wishEditable).partial().extend({
  label: wishEditable.label,
  imageAssetId: z.uuid().optional(),
});
export type CreateWishInput = z.infer<typeof CreateWishInput>;

export const UpdateWishInput = z.object(wishEditable).partial();
export type UpdateWishInput = z.infer<typeof UpdateWishInput>;

// The wardrobe's category chips: how many pieces she has in each, under the sheet's filters;
// `total` is every piece she owns (the dock's badge), whatever the filters.
export const WardrobeSummary = z.object({
  total: z.number().int().min(0),
  categories: z.array(z.object({ category: LEGACY_CATEGORY, count: z.number().int().min(1) })),
  // The Filter's choices: the brands on her pieces and what she has said she wears them for.
  brands: z.array(z.string()).default([]),
  wearFor: z.array(z.string()).default([]),
});
export type WardrobeSummary = z.infer<typeof WardrobeSummary>;

// The wardrobe box (PRD "Your wardrobe box", 14 Dec 2026; on the Wardrobe since 16 Dec): every
// piece she owns, and where Liberty's three looks stand once she reaches 50. The rules that read it
// are @robes/core/wardrobe-box; an unknown state from a later server reads as styling.
export const WardrobeBox = z.object({
  pieces: z.number().int().min(0),
  liberty: z.enum(LIBERTY_STATES).catch('styling'),
});
export type WardrobeBox = z.infer<typeof WardrobeBox>;
