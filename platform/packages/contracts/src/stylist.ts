import { z } from 'zod';
import { LookRole, Proposal, ProposalKey } from './looks';
import { CreateUploadInput } from './media';
import { Season } from './wardrobe';

// The styling workbench (plan 2026-12-10-stylist-first-looks, §5–6): staff routes, `auth:
// 'stylist'` (admins and stylists). A member's id in a path names whose account is read; every
// read and write re-checks the role and is audited in the repository.

const id = z.uuid();
const iso = z.iso.datetime();
const count = z.number().int().min(0);
// A signed photo for the page (private media), or a catalogue picture; null when there's none.
const image = z.string().nullable();
// Which model a drawing stands on: her twin, else Robes' model (S6).
export const StylistModel = z.enum(['twin', 'robes']);

export const StylistUserParams = z.object({ userId: id });
export const StylistSetParams = z.object({ setId: id });
export const StylistLookParams = z.object({ id });

// §5.1: members a stylist could style, newest first.
export const StylistMember = z.object({
  id,
  // Her sign-in address, so staff can find her account (Annie, 11 Dec).
  email: z.string(),
  name: z.string().nullable(),
  pieces: count,
  looks: count,
  inspiration: count,
  model: StylistModel,
  signedUpAt: iso,
  // Her open set, if one is being worked, and whose it is.
  set: z.object({ id, holder: z.string().nullable(), mine: z.boolean() }).nullable(),
});
export type StylistMember = z.infer<typeof StylistMember>;
export const StylistMembers = z.object({ items: z.array(StylistMember) });
export type StylistMembers = z.infer<typeof StylistMembers>;

// §5.3: her style, read-only (S10).
const StyleLook = z.object({
  id,
  name: z.string(),
  createdAt: iso,
  image,
  pieces: z.array(z.string()),
});
export const StylistStyle = z.object({
  member: z.object({ id, name: z.string().nullable() }),
  dna: z.object({
    styleTypes: z.array(z.string()),
    styleIcons: z.array(z.string()),
    brands: z.array(z.string()),
    homeCity: z.string().nullable(),
    currency: z.string().nullable(),
    investmentLevel: z.string().nullable(),
    gender: z.string().nullable(),
    heightCm: z.number().nullable(),
    sizeUk: z.number().nullable(),
    shoeUk: z.number().nullable(),
    season: z.string().nullable(),
    undertone: z.string().nullable(),
    contrast: z.string().nullable(),
  }),
  // Her brief as she left it: kept, waiting, or struck as Not me.
  brief: z.array(
    z.object({
      id,
      list: z.string(),
      state: z.enum(['pending', 'kept', 'struck']),
      text: z.string(),
    }),
  ),
  inspiration: z.array(StyleLook),
  kept: z.array(
    StyleLook.extend({ source: z.string(), wears: count, lastWornOn: z.iso.date().nullable() }),
  ),
  wears: z.array(
    z.object({
      id,
      wornOn: z.iso.date(),
      look: z.string().nullable(),
      pieces: z.array(z.string()),
    }),
  ),
  suggestions: z.array(
    z.object({
      id,
      name: z.string(),
      createdAt: iso,
      image,
      verdict: z.enum(['saved', 'passed']),
    }),
  ),
  verdicts: z.array(
    z.object({
      id,
      subject: z.string().nullable(),
      body: z.string().nullable(),
      liked: z.boolean(),
      createdAt: iso,
    }),
  ),
});
export type StylistStyle = z.infer<typeof StylistStyle>;

// One of her pieces on a rack, and how it's worn.
export const StylistRackPiece = z.object({ pieceId: id, role: LookRole.nullable() });
export type StylistRackPiece = z.infer<typeof StylistRackPiece>;

// How a piece on a look is worn ("untucked", "jumper over the shoulders"; Liberty, 15 Dec 2026),
// keyed by her piece's id or a piece to find's key, as a look's styling is. The drawing reads it.
export const STYLIST_STYLED_MAX = 120;
export const StylistStyling = z.record(
  z.string().min(1).max(64),
  z.string().trim().max(STYLIST_STYLED_MAX),
);
export type StylistStyling = z.infer<typeof StylistStyling>;

// A set holds up to thirty looks: three to start, more added as she keeps styling (Annie, 15 Dec).
export const STYLIST_LOOKS_MAX = 30;
export const StylistLook = z.object({
  id,
  position: z
    .number()
    .int()
    .min(0)
    .max(STYLIST_LOOKS_MAX - 1),
  name: z.string(),
  note: z.string().nullable(),
  pieces: z.array(StylistRackPiece),
  proposals: z.array(Proposal),
  styling: StylistStyling.default({}),
  tags: z.array(z.string()),
  seasons: z.array(Season),
  // The drawing on her (§5.4): stale once the rack has changed since it was drawn.
  frame: z.object({
    image,
    status: z.enum(['pending', 'ready', 'failed']).nullable(),
    stale: z.boolean(),
    model: StylistModel.nullable(),
  }),
  // Sent into her Suggested (Annie, 11 Dec: Send takes the looks ticked, one to three). A sent
  // look stays on the workbench as the record and can't be changed.
  sent: z.boolean(),
  // Once sent, what she has done with it: still in her Suggested, saved, or let go.
  her: z.enum(['suggested', 'saved', 'deleted']).nullable().default(null),
  // The photos of its pieces to find (a photo or a pasted link's, by `stillAssetId`), signed.
  stills: z.record(z.string(), z.string()).default({}),
});
export type StylistLook = z.infer<typeof StylistLook>;

// §5.2: the workbench.
export const StylistBench = z.object({
  set: z.object({
    id,
    status: z.enum(['open', 'sent', 'abandoned']),
    sentAt: iso.nullable(),
    mine: z.boolean(),
  }),
  member: z.object({ id, name: z.string().nullable(), model: StylistModel }),
  // Her tags, in her drawer's order: a look is tagged from these alone.
  tags: z.array(z.string()),
  looks: z.array(StylistLook),
  pieces: z.array(
    z.object({
      id,
      label: z.string(),
      category: z.string().nullable(),
      color: z.string().nullable(),
      brand: z.string().nullable(),
      favourite: z.boolean(),
      wears: count,
      image,
    }),
  ),
  wishlist: z.array(
    z.object({
      id,
      label: z.string(),
      category: z.string().nullable(),
      color: z.string().nullable(),
      brand: z.string().nullable(),
      price: z.string().nullable(),
      url: z.string().nullable(),
      image,
    }),
  ),
});
export type StylistBench = z.infer<typeof StylistBench>;

// A piece to find as the workbench writes it: the fields Robes' own proposals carry. The server
// builds the stored proposal (`proposalOf`) and keys a new one; a piece found in her photograph
// (`capture`) or a draft's anchor are never the workbench's to set.
export const StylistProposalInput = Proposal.pick({
  name: true,
  category: true,
  color: true,
  brand: true,
  retailerHint: true,
  pricePoint: true,
  role: true,
  wishlistItemId: true,
  url: true,
  picture: true,
  note: true,
  // Its photo: one Liberty added for her, or a pasted link's (Annie, 11 Dec). The repo checks it
  // is the member's own.
  stillAssetId: true,
}).extend({ key: ProposalKey.optional() });
export type StylistProposalInput = z.infer<typeof StylistProposalInput>;

// The name is a tile's 22 characters, as Robes names a look (S3).
export const STYLIST_NAME_MAX = 22;
export const PatchStylistLookInput = z.object({
  name: z.string().trim().max(STYLIST_NAME_MAX).optional(),
  note: z.string().trim().max(2000).nullable().optional(),
  pieces: z.array(StylistRackPiece).max(20).optional(),
  proposals: z.array(StylistProposalInput).max(20).optional(),
  // The whole map: a note for a row no longer on the rack is dropped by the server.
  styling: StylistStyling.optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(2).optional(),
  seasons: z.array(Season).max(4).optional(),
});
export type PatchStylistLookInput = z.infer<typeof PatchStylistLookInput>;

// The claim: her set, opened (or already the stylist's own).
export const StylistClaim = z.object({ setId: id });
export type StylistClaim = z.infer<typeof StylistClaim>;

// Send (§5.5): the looks to send, one to three of the set's own not sent yet. A set is sent as
// often as she likes (Annie, 15 Dec 2026).
export const SendStylistSetInput = z.object({
  lookIds: z.array(id).min(1).max(3),
});
export type SendStylistSetInput = z.infer<typeof SendStylistSetInput>;

// "Draw on her": the drawing is queued, or that rack is drawn already.
export const StylistFrameOutput = z.object({ status: z.enum(['pending', 'ready']) });
export type StylistFrameOutput = z.infer<typeof StylistFrameOutput>;

// Add to wishlist by photo or pasted link, as she adds one (Annie, 11 Dec). The photo is stored in
// her account (her yes to photo reading first) and the link read as hers is, held where she never
// sees it; either reaches her wishlist only with a look that is sent.
export const StylistPhotoInput = CreateUploadInput.pick({ contentType: true, bytes: true });
export type StylistPhotoInput = z.infer<typeof StylistPhotoInput>;
export const StylistPhotoParams = z.object({ setId: id, assetId: id });
export const StylistPhoto = z.object({
  assetId: id,
  status: z.enum(['pending', 'ready', 'failed']),
  image,
});
export type StylistPhoto = z.infer<typeof StylistPhoto>;

export const StylistLinkInput = z.object({
  url: z.url({ protocol: /^https?$/ }).max(2048),
});
export type StylistLinkInput = z.infer<typeof StylistLinkInput>;
export const StylistLinkStarted = z.object({ jobId: id });
export type StylistLinkStarted = z.infer<typeof StylistLinkStarted>;
export const StylistLinkParams = z.object({ setId: id, jobId: id });
// What the page said of the piece, for the form to open on. `reading` while its photo is fetched
// and read; `assetId` is that photo once stored.
export const StylistLinkPiece = z.object({
  status: z.enum(['working', 'ready', 'failed']),
  piece: z
    .object({
      name: z.string(),
      brand: z.string().nullable(),
      category: z.string(),
      color: z.string().nullable(),
      price: z.string().nullable(),
      url: z.string().nullable(),
      assetId: id.nullable(),
      image,
      reading: z.boolean(),
    })
    .nullable(),
});
export type StylistLinkPiece = z.infer<typeof StylistLinkPiece>;

// The sets sent, newest first (Annie, 11 Dec): a record to revisit.
export const StylistSent = z.object({
  items: z.array(
    z.object({
      setId: id,
      member: z.object({ id, email: z.string(), name: z.string().nullable() }),
      sentAt: iso.nullable(),
      by: z.string().nullable(),
      looks: count,
      saved: count,
      deleted: count,
    }),
  ),
});
export type StylistSent = z.infer<typeof StylistSent>;
