import { TAGS_MAX } from '@robes/core/filters';
import {
  ASK_MAX_CHARS,
  ASK_RACK_MAX,
  ASK_REASONS,
  ASK_REASONS_MAX,
  ASK_THREAD_MAX,
  BALANCE_NOTE_MAX,
  BALANCES,
  LOOK_STATUSES,
  PICTURE_NOTE_MAX,
  PROPOSAL_KEY_PATTERN,
} from '@robes/core/looks';
import { z } from 'zod';
import { ShopPicture } from './shop';
import { LEGACY_CATEGORY, Piece, PieceImage, SeasonBand, Seasons } from './wardrobe';

// Style a piece: one of her pieces, or a piece described in words.
export const LookAnchorInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('piece'), pieceId: z.uuid() }),
  z.object({ type: z.literal('text'), text: z.string().trim().min(2).max(300) }),
]);
export type LookAnchorInput = z.infer<typeof LookAnchorInput>;

// Where the pieces of a new look come from: her chip, or her own words when they name none.
const BalanceFields = {
  balance: z.enum(BALANCES).optional(),
  balanceNote: z.string().trim().min(1).max(BALANCE_NOTE_MAX).optional(),
};

export const GenerateLookInput = z.object({
  anchor: LookAnchorInput,
  occasion: z.string().trim().max(120).optional(),
  ...BalanceFields,
});
export type GenerateLookInput = z.infer<typeof GenerateLookInput>;

// One piece of a styled way (style-piece v2): what she'd wear, and her own piece when she owns it.
export const IdeaPiece = z.object({
  name: z.string(),
  category: z.string(),
  color: z.string(),
  colorHex: z.string().nullable(),
  role: z.string().nullable(),
  brand: z.string(),
  retailerHint: z.string(),
  pricePoint: z.string(),
  pieceId: z.uuid().nullable(),
});
export type IdeaPiece = z.infer<typeof IdeaPiece>;

export const IdeaWay = z.object({
  eyebrow: z.string(),
  title: z.string(),
  // v3 ways are one scene line; ideas before it carry the three-paragraph prose instead.
  scene: z.string().default(''),
  outfit: z.string().default(''),
  details: z.string().default(''),
  accessories: z.string().default(''),
  tags: z.array(z.string()),
  // Ideas from before v2 have none.
  pieces: z.array(IdeaPiece).default([]),
});
export type IdeaWay = z.infer<typeof IdeaWay>;

// Only the hero frame renders up front; the others stay `deferred` until she asks (UX-09).
export const FrameStatus = z.enum(['pending', 'ready', 'failed', 'deferred']);
export type FrameStatus = z.infer<typeof FrameStatus>;

export const IdeaFrame = z.object({
  idx: z.number().int().min(0),
  status: FrameStatus,
  image: PieceImage.nullable(),
});
export type IdeaFrame = z.infer<typeof IdeaFrame>;

export const Idea = z.object({
  id: z.uuid(),
  title: z.string(),
  subtitle: z.string().nullable(),
  anchor: z.discriminatedUnion('type', [
    z.object({ type: z.literal('piece'), pieceId: z.uuid(), label: z.string() }),
    z.object({ type: z.literal('text'), label: z.string() }),
  ]),
  // True when the piece couldn't be styled and Robes styled a fallback instead.
  fallback: z.boolean(),
  wearer: z.enum(['woman', 'man']),
  ways: z.array(IdeaWay),
  // Empty until the images stage finishes; the job's SSE stream carries live progress.
  frames: z.array(IdeaFrame),
  jobId: z.uuid().nullable(),
  savedAt: z.iso.datetime().nullable(),
  expiresAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type Idea = z.infer<typeof Idea>;

export const IdeaParams = z.object({ id: z.uuid() });

export const ListIdeasInput = z.object({
  limit: z.coerce.number().int().min(1).max(60).default(30),
});
export type ListIdeasInput = z.infer<typeof ListIdeasInput>;

export const IdeaList = z.object({ items: z.array(Idea) });
export type IdeaList = z.infer<typeof IdeaList>;

// Saved looks (M4 task 6): pieces in order, named by her, worn on days.
export const LookRole = z.enum(['canvas', 'anchor', 'texture', 'exclamation']);

// Look states (docs/look-states-brief.md): Robes' offer, her draft, a look she kept.
export const LookStatus = z.enum(LOOK_STATUSES);
export type LookStatus = z.infer<typeof LookStatus>;

// A rack row is keyed by her piece's id, or a proposal's own key.
export const ProposalKey = z.string().regex(PROPOSAL_KEY_PATTERN);
export const RackKey = z.union([z.uuid(), ProposalKey]);

// A piece found in her photograph of the look and not filed yet (Capture PRD 1c.6): where its
// read lives, so it can be matched or added later, and what the read saw. On the rack it is a
// suggestion from her photo, never Robes' proposal: nothing files it to her wardrobe or wishlist
// until she does.
export const CaptureRead = z.object({
  readId: z.uuid(),
  index: z.number().int().min(0).max(7),
  cropAssetId: z.uuid(),
  material: z.string().max(60).nullable().default(null),
  // Her piece it very likely is ("Looks like your …"), when the read saw one.
  suggestedPieceId: z.uuid().nullable().default(null),
  // Her next likeliest pieces, offered one at a time once she says the one above is not it
  // (Annie, 27 Nov). Defaulted: an older app sends none and reads none.
  alsoSuggestedIds: z.array(z.uuid()).max(4).default([]),
});
export type CaptureRead = z.infer<typeof CaptureRead>;

// A piece Robes proposes for the look, not hers yet (♡ saves it to her wishlist).
export const Proposal = z.object({
  key: ProposalKey,
  name: z.string().trim().min(1).max(120),
  category: LEGACY_CATEGORY.catch('Other'),
  color: z.string().max(40).default(''),
  brand: z.string().max(60).default(''),
  retailerHint: z.string().max(60).default(''),
  pricePoint: z.string().max(20).default(''),
  role: LookRole.nullable().default(null),
  wishlisted: z.boolean().default(false),
  // The wish it stands for, when it came from her wishlist or Save filed it there (plan
  // 2026-11-09 R1); the wishlist's own row, never a second copy.
  wishlistItemId: z.uuid().nullable().default(null),
  // Set on a piece found in her photograph (Capture PRD 1c): the row is hers to match or add.
  capture: CaptureRead.nullable().default(null),
  // The shop's own page for the piece (a seeded look's pieces, 23 Nov): Save files it to the wish.
  url: z
    .url({ protocol: /^https$/ })
    .max(2048)
    .nullable()
    .optional(),
  // Her asset row for the piece's still (a seeded look's pieces): shown on the rack, and the
  // wish's picture once Save files it.
  stillAssetId: z.uuid().nullable().optional(),
  // The catalogue's picture of a piece from the Shop (found by Robes, or ticked in the picker):
  // shown on its row from the catalogue's CDN. Robes keeps no copy, so a wish filed from it has
  // no picture yet.
  picture: ShopPicture,
  // The wish the draft was started from (Style a piece on a wish): the look's anchor, held through
  // every change the prompt makes. Set by the server only; a rack saved from the app keeps it.
  anchor: z.boolean().optional(),
  // A word about the piece from Robes' stylist (plan 2026-12-10, Annie 11 Dec): filed with it as
  // the wish's note when she saves the look.
  note: z.string().trim().max(500).optional(),
});
export type Proposal = z.infer<typeof Proposal>;

const RackRowJson = z.object({
  key: RackKey,
  pieceId: z.uuid().nullable(),
  name: z.string().max(120),
  category: z.string().max(40),
  categoryL2: z.string().max(60).nullable().optional(),
  brand: z.string().max(60).nullable(),
  role: LookRole.nullable(),
  proposal: Proposal.nullable(),
});
// A draft's working note per row: what a change replaced, or that the prompt put it back.
export const RowEdit = z.object({ was: RackRowJson.optional(), back: z.boolean().optional() });
const MAX_ROWS = 20;
const keyed = <T extends z.ZodType>(value: T) =>
  z
    .record(RackKey, value)
    .refine((r) => Object.keys(r).length <= MAX_ROWS, { message: 'too many rows' });
export const Styling = keyed(z.string().trim().min(1).max(120));
export const Edits = keyed(RowEdit);

export const LookPieceInput = z.object({
  pieceId: z.uuid(),
  slot: z.string().trim().max(40).nullable().optional(),
  role: LookRole.nullable().optional(),
});

const lookName = z.string().trim().min(1).max(120);
const wornOn = z.iso.date();

// The piece a suggestion was styled around, as its tile and eyebrow need it.
export const LookAnchor = z.object({
  id: z.uuid(),
  label: z.string(),
  brand: z.string().nullable(),
  image: PieceImage.nullable(),
});
export type LookAnchor = z.infer<typeof LookAnchor>;

// One of her photographs of a look (app.look_images): the asset, and its place in the stack.
export const LookImage = z.object({
  id: z.uuid(),
  image: PieceImage,
  position: z.number().int().min(0),
});
export type LookImage = z.infer<typeof LookImage>;

export const Look = z.object({
  id: z.uuid(),
  status: LookStatus,
  name: z.string(),
  // True while the name is Robes' suggestion; naming it makes it hers.
  nameProvisional: z.boolean(),
  note: z.string().nullable(),
  source: z.string(),
  originLookId: z.uuid().nullable(),
  climateBand: SeasonBand,
  // The seasons it is for (Felix rebuild D12); `climateBand` is derived from them. Defaulted so a
  // phone build ahead of the server still parses an older response.
  seasons: Seasons.default([]),
  // What she wears the look for (Felix 3e Details › Tags): her own tags on the look, in the tag
  // namespace she shares with her pieces. Defaulted across skew.
  tags: z.array(z.string()).default([]),
  // The look's picture — the record, its cover on the Lookbook and in the diary: the one she picked
  // of `photo` and `model`, else her photograph when she has one, else Robes' picture.
  image: PieceImage.nullable(),
  // Her own photograph of the look, and Robes' picture of it (the frame, else the render on her
  // model). With both, the look page's You / Model pair chooses the record (Look redline 27 Oct).
  photo: PieceImage.nullable(),
  model: PieceImage.nullable(),
  record: z.enum(['photo', 'model']),
  // Her photographs of the look, the one in front first (D13): `photo` is the first of these. Robes'
  // picture is `model`, never one of them. Defaulted across version skew.
  images: z.array(LookImage).default([]),
  // She took Robes' picture off the stack (D19): kept, not destroyed, and `model` reads null until
  // the next redraw lands and brings a fresh one back as the cover. Defaulted across skew.
  robesHidden: z.boolean().default(false),
  // Her note on how Robes' picture is drawn ("sleeves rolled up", D21): every redraw reads it, and
  // it never changes the pieces. Her own words, verbatim. Defaulted across skew.
  pictureNote: z.string().nullable().default(null),
  // True when the picture is Robes' frame: it holds through every state and edits re-draw it,
  // until she dresses the look on her model (Annie, 1 Dec), when her model leads (`shot`).
  frame: z.boolean(),
  // Robes' own shot of a look she has dressed on her model: kept beside her model, which leads
  // (Dress your model on a look Robes framed, Annie 1 Dec). Null otherwise. Defaulted across skew.
  shot: PieceImage.nullable().default(null),
  // A frame re-drawing for the rack as it stands now.
  framePending: z.boolean(),
  composedByRobes: z.boolean(),
  // "See it on me": where the render on her model stands (absent when never asked).
  onModel: z.enum(['pending', 'ready', 'failed']).nullable().optional(),
  // The picture was drawn for another rack than the one on the look now (plan 2026-11-03 §1.4):
  // the draft reads stale until she asks for the model again, or saves. Defaulted for older servers.
  pictureStale: z.boolean().default(false),
  // Robes' picture was drawn on a model other than the one her looks stand on now (her twin
  // created, redrawn or deleted, or another Robes model chosen): opening the look draws it again
  // on her model (useDressOnOpen). Defaulted for older servers.
  modelStale: z.boolean().default(false),
  // Robes' picture stands on a Robes model, not on her (plan 2026-11-05 §2.4): the look wears the
  // `Robes model` tag. Read from what the picture was drawn on, never from her account.
  onRobesModel: z.boolean().default(false),
  pieces: z.array(
    z.object({ piece: Piece, slot: z.string().nullable(), role: LookRole.nullable() }),
  ),
  proposals: z.array(Proposal),
  // The crop of each piece found in her photograph and not filed yet, by its row's key (Capture
  // PRD 1c.6). Defaulted across version skew.
  captureImages: z.record(z.string(), PieceImage).default({}),
  // Each proposal's still, by its key (a seeded look's pieces).
  proposalImages: z.record(z.string(), PieceImage).optional(),
  styling: z.record(z.string(), z.string()),
  edits: z.record(z.string(), RowEdit),
  anchor: LookAnchor.nullable(),
  setId: z.uuid().nullable(),
  setIndex: z.number().int().nullable(),
  // The seeded drop the look came from ('xmas-2026'), else null (plan "Seeded Christmas looks").
  seedId: z.string().nullable().optional(),
  // The day her words named: offered on Save, never filed by itself.
  dateHint: wornOn.nullable(),
  timesWorn: z.number().int().min(0),
  lastWornOn: wornOn.nullable(),
  // The days it is pinned on from yesterday on, earliest first; the client keeps her today on.
  // Defaulted so a phone build ahead of the server still parses an older response.
  pinnedOn: z.array(wornOn).default([]),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Look = z.infer<typeof Look>;

export const LookParams = z.object({ id: z.uuid() });
// One piece to find on a look, by its proposal key (the heart, wishProposal).
export const LookProposalParams = z.object({ id: z.uuid(), key: ProposalKey });
export const WearParams = z.object({ id: z.uuid(), date: wornOn });

export const ListLooksInput = z.object({
  limit: z.coerce.number().int().min(1).max(60).default(30),
  cursor: z.string().max(200).optional(),
  status: LookStatus.default('saved'),
  // The piece page's "Robes suggested" rail.
  anchorPieceId: z.uuid().optional(),
  // The piece page's "In N looks": the looks this piece is on.
  pieceId: z.uuid().optional(),
});
export type ListLooksInput = z.infer<typeof ListLooksInput>;

export const LookPage = z.object({ items: z.array(Look), nextCursor: z.string().nullable() });
export type LookPage = z.infer<typeof LookPage>;

const rackFields = {
  proposals: z.array(Proposal).max(MAX_ROWS),
  styling: Styling,
  edits: Edits,
  dateHint: wornOn.nullable(),
};

export const CreateLookInput = z.object({
  name: lookName.optional(),
  note: z.string().trim().max(2000).nullable().optional(),
  climateBand: SeasonBand.optional(),
  seasons: Seasons.optional(),
  pieces: z.array(LookPieceInput).max(50),
  // A draft is hers, unsaved; five wait at most (letGoOldest makes room for a sixth).
  status: z.enum(['saved', 'draft']).optional(),
  letGoOldest: z.boolean().optional(),
  anchorPieceId: z.uuid().optional(),
  // Home's Capture (Capture PRD 1c): her photograph, already uploaded, starts the draft as its
  // picture. The asset is hers or there is nothing to make.
  photoAssetId: z.uuid().optional(),
  ...z.object(rackFields).partial().shape,
});
export type CreateLookInput = z.infer<typeof CreateLookInput>;

// "Update" edits in place; "Save as new" is POST /looks/:id/variants (UX-28).
export const UpdateLookInput = z
  .object({
    name: lookName,
    note: z.string().trim().max(2000).nullable(),
    // Either spelling of the season: `seasons` wins when both are sent (D12).
    climateBand: SeasonBand,
    seasons: Seasons,
    // Details › Tags: the whole set, replaced; as many as she likes (TAGS_MAX bounds a request).
    tags: z.array(z.string().trim().min(1).max(40)).max(TAGS_MAX),
    pieces: z.array(LookPieceInput).max(50),
    ...rackFields,
    // Editing a suggestion makes it a draft: at five drafts, she lets the oldest go.
    letGoOldest: z.boolean(),
    // ↻ on a suggested look's row (legacy 0.1): the swap lands on the suggestion, which stays one.
    keepSuggested: z.boolean(),
    // You / Model: which picture is the record.
    record: z.enum(['photo', 'model']),
    // Found rows filed in this write (`fileRow`): each found row's key, and the row it became
    // (her piece's id, or the wish's key). Her picture wore the found piece, so filing keeps it
    // current (Annie, 26 Nov); the server checks each against the look before it counts.
    filed: z.array(z.object({ from: ProposalKey, to: RackKey })).max(MAX_ROWS),
  })
  .partial();
export type UpdateLookInput = z.infer<typeof UpdateLookInput>;

// Her own photograph of the look, once the bytes are uploaded: the asset is hers or there is
// nothing to attach (the composite key on app.looks makes that true in the database too).
export const LookPhotoInput = z.object({ assetId: z.uuid() });
export type LookPhotoInput = z.infer<typeof LookPhotoInput>;

// The image stack (D13): a photograph joins at the back; one of hers, or Robes' picture (`null`),
// comes to the front and leads the look.
export const LookImageParams = z.object({ id: z.uuid(), imageId: z.uuid() });
export const LookCoverInput = z.object({ imageId: z.uuid().nullable() });
export type LookCoverInput = z.infer<typeof LookCoverInput>;
// Robes' picture off the stack, or back on it (D19). Hidden, it is kept; a look always keeps one
// image, so it can be hidden only behind a photograph of hers (409 look_needs_image).
export const LookRobesInput = z.object({ hidden: z.boolean() });
export type LookRobesInput = z.infer<typeof LookRobesInput>;

// Redraw Robes' picture (renderOnModel, frame). `note` is the AdjustSheet's Send (D21): her words
// on how the picture is drawn, kept on the look for every later redraw; an empty one clears it.
// Absent, the look's own note stands. The pieces never change here. `fresh` draws again even when
// the picture already wears this rack: she said it is not styled right (a thumbs down's Not
// styled right, or a styling note the piece already carries asked again; Liberty, 9 Dec 2026).
export const RedrawLookInput = z.object({
  note: z.string().trim().max(PICTURE_NOTE_MAX).optional(),
  fresh: z.boolean().optional(),
});
export type RedrawLookInput = z.infer<typeof RedrawLookInput>;

export const WearInput = z.object({ wornOn });
export const Wear = z.object({
  id: z.uuid(),
  lookId: z.uuid(),
  wornOn,
  pieceIds: z.array(z.uuid()),
});
export type Wear = z.infer<typeof Wear>;

// One wear as the look's record reads it: the day, and the pieces she wore THAT day, named.
// The names come from the snapshot, so the row keeps saying what she wore after the look moves
// on; a piece she has since let go of has no name left to give and is counted, not named.
export const LookWear = z.object({
  id: z.uuid(),
  wornOn,
  pieces: z.array(z.object({ id: z.uuid(), label: z.string().nullable() })),
});
export type LookWear = z.infer<typeof LookWear>;
export const LookWearPage = z.object({ items: z.array(LookWear) });
export type LookWearPage = z.infer<typeof LookWearPage>;

export const SaveWayInput = z.object({ wayIdx: z.number().int().min(0).max(2) });

// Suggested or draft → saved; a name she typed makes it hers.
// `date` (the diary home's draft, plan 2026-11-03 D5): saving pins the look to that day in the
// same act — the one way a look reaches a day before she picks one herself.
export const SaveLookInput = z.object({ name: lookName.optional(), date: wornOn.optional() });

// Dress it again (plan 2026-11-03 §1.4): the look re-written in place from the same brief; `note`
// is her answer to "What's not right with this one?".
export const RestyleLookInput = z.object({ note: z.string().trim().max(300).optional() });
export type RestyleLookInput = z.infer<typeof RestyleLookInput>;

// A new look in her words: three suggested looks for a day (dated when her words or a door name one).
// The prompt box's pieces and place (Front Door design 3k): pieces of hers every look is built
// around, and where she is that day when it is not home. Both are ids and intent only (SEC-16).
const PromptAround = {
  pieceIds: z.array(z.uuid()).max(8).optional(),
  // Style a piece (handoff 24 Nov): the piece of hers the draft starts from. It is the look's
  // anchor, so every change the prompt makes keeps it; only her own hand in Edit takes it off.
  anchorPieceId: z.uuid().optional(),
  // A wish she is thinking of buying (Annie, 24 Nov): the draft is styled around it, with her
  // wardrobe, and holds it as its anchor the same way. Never with `anchorPieceId`.
  anchorWishId: z.uuid().optional(),
  // × on the weather chip: the look is dressed for the day without its forecast.
  weather: z.boolean().optional(),
  place: z
    .object({
      city: z.string().trim().min(1).max(120),
      country: z.string().trim().max(120).nullable().default(null),
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
    })
    .optional(),
};
export const PromptLookInput = z
  .object({
    prompt: z.string().trim().min(2).max(300),
    date: wornOn.optional(),
    // The diary's prompt box (plan 2026-11-03): ONE look, minted as her draft for the day, in the
    // day's slot. Without it her words still deal three suggestions on the deck (the Create sheet).
    draft: z.boolean().optional(),
    ...PromptAround,
    ...BalanceFields,
  })
  .refine((v) => !(v.anchorPieceId && v.anchorWishId), {
    message: 'A look starts from one piece or one wish',
    path: ['anchorWishId'],
  });
export type PromptLookInput = z.infer<typeof PromptLookInput>;

// The keep-or-pass deck: one generation's looks, in the order Robes wrote them.
export const LookSetParams = z.object({ id: z.uuid() });
export const LookSet = z.object({
  id: z.uuid(),
  mode: z.enum(['piece', 'prompt']),
  // Her words, for a prompted set.
  prompt: z.string().nullable(),
  anchor: LookAnchor.nullable(),
  dateHint: wornOn.nullable(),
  jobId: z.uuid().nullable(),
  looks: z.array(Look),
});
export type LookSet = z.infer<typeof LookSet>;

// ── The look prompt (docs/look-prompt-brief.md) ──────────────────────────
export const AskSurface = z.enum(['draft', 'saved', 'suggested', 'day']);
const AskRackRow = z.object({
  key: RackKey,
  // Her piece (its facts come from her wardrobe, never from here), or a proposal's words.
  pieceId: z.uuid().nullable(),
  proposal: Proposal.pick({ name: true, category: true, brand: true }).nullable(),
  keep: z.boolean().default(false),
  was: z.string().trim().max(120).nullable().default(null),
  styled: z.string().trim().max(120).nullable().default(null),
});
// Her ask says something: her words, or at least one reason she tapped (look prompt PRD F10).
const askSaysSomething = (v: { text: string; reasons?: readonly string[] | undefined }) =>
  v.text.length > 0 || (v.reasons?.length ?? 0) > 0;
const LookAskFields = z.object({
  surface: AskSurface,
  text: z.string().trim().max(ASK_MAX_CHARS),
  // What she tapped after a thumbs down (F8, F11): the aspects to change, the rest kept. Her
  // words may ride with them or be left out.
  reasons: z.array(z.enum(ASK_REASONS)).max(ASK_REASONS_MAX).optional(),
  // The exchange while the box is open; never stored anywhere but this job.
  thread: z
    .array(z.object({ who: z.enum(['her', 'robes']), text: z.string().trim().max(400) }))
    .max(ASK_THREAD_MAX)
    .default([]),
  rack: z.array(AskRackRow).min(1).max(ASK_RACK_MAX),
  // The Shop toggle (Front Door PRD rev 3 §4.6, plan R1): off (`owned`) and the answer draws from
  // her wardrobe alone; on (`mix`) it may reach for her wishlist and new pieces. Unset reads as
  // the older clients' wardrobe-first pool.
  balance: z.enum(BALANCES).optional(),
  context: z
    .object({
      day: z.string().trim().max(40).optional(),
      weather: z.string().trim().max(60).optional(),
      occasion: z.string().trim().max(80).optional(),
    })
    .optional(),
});
export const LookAskInput = LookAskFields.refine(askSaysSomething, { path: ['text'] });
export type LookAskInput = z.infer<typeof LookAskInput>;
export const LookAskJobInput = LookAskFields.extend({ lookId: z.uuid() }).refine(askSaysSomething, {
  path: ['text'],
});

export const AskIntent = z.enum([
  'swap',
  'back',
  'rule',
  'styled',
  'clarify',
  'draft',
  'none',
  // A note about the whole photograph (look-ask v5, docked prompt PRD M5): `picture` carries it.
  'picture',
]);
export const AskTarget = z.union([
  z.object({
    pieceId: z.uuid(),
    name: z.string(),
    category: z.string(),
    categoryL2: z.string().nullable().optional(),
    brand: z.string().nullable(),
  }),
  z.object({
    proposal: z.object({
      name: z.string(),
      category: z.string(),
      color: z.string(),
      brand: z.string(),
      retailerHint: z.string(),
      pricePoint: z.string(),
      // A swap to a piece on her wishlist keeps its row's identity.
      wishlisted: z.boolean().optional(),
      wishlistItemId: z.uuid().nullable().optional(),
      // The shop's page for it, and the catalogue's picture, when Robes found the piece in the
      // catalogue (Shop on).
      url: z
        .url({ protocol: /^https$/ })
        .max(2048)
        .nullable()
        .optional(),
      picture: ShopPicture,
    }),
  }),
]);
// An EDIT against the rack she sent, keyed by her row keys — never a new look.
export const LookAskResult = z.object({
  intent: AskIntent,
  reply: z.string(),
  swaps: z.array(z.object({ key: RackKey, to: AskTarget })),
  // Pieces put on the look as new rows ("add high heels" on a look with no shoes); nothing is
  // taken off for them. Absent from an older worker's answer.
  adds: z.array(AskTarget).max(8).default([]),
  back: z.array(RackKey),
  backAll: z.boolean(),
  styled: z.array(z.object({ key: RackKey, note: z.string() })),
  // Lengths she gave her own pieces ("the jumper is cropped"), already kept on each piece (look-ask
  // v8). Nothing on the rack changes for them, but the picture must be drawn again. Absent from an
  // older worker's answer.
  lengths: z
    .array(z.object({ key: RackKey, length: z.string() }))
    .max(10)
    .default([]),
  // Robes' wording of a vague ask, written into her field for her to send or edit.
  draft: z.string(),
  // A rule in her voice; it waits under Robes noticed (`noticed` true when it was added).
  rule: z.string(),
  noticed: z.boolean(),
  // Robes' one question about the change it made ("How do the new shoes look?", F3); absent
  // from an older worker's answer, and the client falls back to its own.
  followUp: z.string().max(120).optional(),
  // Her note about the whole photograph ("a different pose"), for the look's picture note and a
  // redraw; only with intent "picture", absent from an older worker's answer.
  picture: z.string().max(240).optional(),
});
export type LookAskResult = z.infer<typeof LookAskResult>;

// key_piece job input: a piece, her words for a day, or ↻ on one suggested look.
export const KeyPieceJobInput = z.union([
  GenerateLookInput,
  z.object({
    mode: z.literal('prompt'),
    prompt: z.string().min(2).max(300),
    date: wornOn.optional(),
    // The prompt box's door (plan 2026-11-03): one look, minted as her draft for the day.
    draft: z.literal(true).optional(),
    ...PromptAround,
    ...BalanceFields,
  }),
  z.object({ mode: z.literal('restyle'), lookId: z.uuid(), note: z.string().max(300).optional() }),
]);
export type KeyPieceJobInput = z.infer<typeof KeyPieceJobInput>;

export const IdeaFrameParams = z.object({
  id: z.uuid(),
  idx: z.coerce.number().int().min(0).max(2),
});

// look_render job input: one frame of an idea, or one item of a daily look, rendered on demand.
export const LookRenderInput = z.discriminatedUnion('target', [
  z.object({ target: z.literal('idea'), ideaId: z.uuid(), idx: z.number().int().min(0).max(2) }),
  z.object({
    target: z.literal('daily'),
    dailyLookId: z.uuid(),
    itemIdx: z.number().int().min(0).max(20),
  }),
  // A saved look on her model; renderKey pins which model and rack the render is for. `fresh`
  // draws it anew, never on the picture she has (avatar v20: Not styled right, a new note).
  z.object({
    target: z.literal('look'),
    lookId: z.uuid(),
    renderKey: z.string().min(1).max(400),
    fresh: z.boolean().optional(),
  }),
  // Robes' frame of a look: drawn for a suggestion that has none yet, or re-dressed after an edit.
  z.object({
    target: z.literal('frame'),
    lookId: z.uuid(),
    frameKey: z.string().min(1).max(400),
  }),
  // A look Robes' stylist is building for her, drawn on her before it is sent (plan 2026-12-10).
  // Started by the styling workbench only; job input never reaches an app.
  z.object({
    target: z.literal('stylist'),
    stylistLookId: z.uuid(),
    frameKey: z.string().min(1).max(400),
  }),
]);
export type LookRenderInput = z.infer<typeof LookRenderInput>;
