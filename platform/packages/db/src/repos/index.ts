import type { Db } from '../client';
import { adminRepo } from './admin';
import { adminReadsRepo } from './admin-reads';
import { assetProcessingRepo, assetsRepo, staleUploadsRepo } from './assets';
import { avatarCellsRepo } from './avatar-cells';
import { consentsRepo } from './consents';
import { dailyLooksRepo } from './daily-looks';
import { accountDeletionRepo, deletionRepo } from './deletion';
import { emailClicksRepo } from './email-clicks';
import { dataExportRepo, exportsRepo } from './exports';
import { flagsRepo } from './flags';
import { framesRepo } from './frames';
import { ideasRepo } from './ideas';
import { inboxIntakeRepo, inboxRepo } from './inbox';
import { inboxAddressRepo, mintInboxAddress } from './inbox-address';
import { jobRunnerRepo, jobsRepo } from './jobs';
import { ledgerRepo } from './ledger';
import { looksRepo } from './looks';
import { maintenanceRepo } from './maintenance';
import { modelRepo } from './model';
import { modelRenderRepo } from './model-render';
import { notifierRepo } from './notifier';
import { overnightRepo } from './overnight';
import { passedPinsRepo } from './passed-pins';
import { photoReadRepo } from './photo-reads';
import { detailRereadRepo, pieceAnalysisRepo } from './piece-analysis';
import { planRepo } from './plan';
import { profilesRepo } from './profiles';
import { pushDeliveryRepo, pushTokensRepo } from './push-tokens';
import { rateLimitRepo } from './rate-limits';
import { seedsRepo } from './seeds';
import { publicSharesRepo, sharesRepo } from './shares';
import { shopProductsRepo } from './shop-products';
import { styleBriefRepo, styleDnaRepo, styleMemoryRepo } from './style-dna';
import { styleAnalysisRepo, styleProfileRepo } from './style-profile';
import { stylingRepo } from './styling';
import { stylistFramesRepo, stylistRepo } from './stylist';
import { suggestedLooksRepo } from './suggested';
import { tagsRepo } from './tags';
import { tripsRepo } from './trips';
import { twinArchivesRepo } from './twin-archives';
import { uiStateRepo } from './ui-state';
import { usageRepo } from './usage';
import { waitlistRepo } from './waitlist';
import { wardrobeRepo } from './wardrobe';
import { wishlistRepo } from './wishlist';

// User-scoped repositories: every method takes the verified UserId first (CLAUDE.md rule 7).
export function createRepositories(db: Db) {
  return {
    admin: adminRepo(db),
    // Admin-only; every method re-checks the actor and audits (SEC-11).
    adminReads: adminReadsRepo(db),
    assets: assetsRepo(db),
    // The shared model catalog: keyed by picks, holds no user data (SEC-22).
    avatarCells: avatarCellsRepo(db),
    consents: consentsRepo(db),
    dailyLooks: dailyLooksRepo(db),
    deletion: deletionRepo(db),
    // Her clicks on links in Robes' emails, recorded by the signed redirect (/l/:token).
    emailClicks: emailClicksRepo(db),
    exports: exportsRepo(db),
    flags: flagsRepo(db),
    frames: framesRepo(db),
    ideas: ideasRepo(db),
    inbox: inboxRepo(db),
    inboxAddress: inboxAddressRepo(db),
    looks: looksRepo(db),
    model: modelRepo(db),
    jobs: jobsRepo(db),
    // API rate-limit counters (SEC-33); keyed by route + user or IP, no user rows.
    rateLimits: rateLimitRepo(db),
    // Global capacity check only; holds no per-user data.
    capacity: { isExhausted: ledgerRepo(db).isExhausted },
    plan: planRepo(db),
    profiles: profilesRepo(db),
    // The catalogue's records of Shop pieces, an hour at a time; no user rows.
    shopProducts: shopProductsRepo(db),
    uiState: uiStateRepo(db),
    // Public signups (SEC-60): insert-only for callers; confirmation by signed link.
    waitlist: waitlistRepo(db),
    // Token-addressed public reads (the token is the capability, SEC-13); no user id.
    publicShares: publicSharesRepo(db),
    // Seeded drops of looks in her account: which she has had, landing one, retiring one.
    seeds: seedsRepo(db),
    shares: sharesRepo(db),
    pushTokens: pushTokensRepo(db),
    styleProfile: styleProfileRepo(db),
    // Her Style DNA, the brief in her words and the memory (legacy Settings + style memory).
    styleDna: styleDnaRepo(db),
    styleMemory: styleMemoryRepo(db),
    // Stylist first looks: staff-only; every method re-checks the actor's role and audits.
    stylist: stylistRepo(db),
    // Her tag list, shared by her looks and pieces (tags cleanup, 26 Nov).
    tags: tagsRepo(db),
    usage: usageRepo(db),
    trips: tripsRepo(db),
    wardrobe: wardrobeRepo(db),
    wishlist: wishlistRepo(db),
  };
}

// System repositories for workers; addressed by record id, never exposed to route handlers.
export function createSystemRepositories(db: Db) {
  return {
    accountDeletion: accountDeletionRepo(db),
    dataExport: dataExportRepo(db),
    assets: assetProcessingRepo(db),
    jobs: jobRunnerRepo(db),
    ledger: ledgerRepo(db),
    inboxIntake: inboxIntakeRepo(db),
    maintenance: maintenanceRepo(db),
    avatarCells: avatarCellsRepo(db),
    modelRender: modelRenderRepo(db),
    notifier: notifierRepo(db),
    overnight: overnightRepo(db),
    // D23: pinned looks filed as worn once their day has ended in her timezone.
    passedPins: passedPinsRepo(db),
    // D20: look photos uploaded and never attached.
    staleUploads: staleUploadsRepo(db),
    // A deleted twin, held 30 days so it can be put back at her ask.
    twinArchives: twinArchivesRepo(db),
    pushDelivery: pushDeliveryRepo(db),
    pieces: pieceAnalysisRepo(db),
    // The one-off re-read of existing wardrobes for each piece's defining detail.
    detailReread: detailRereadRepo(db),
    // wardrobe_pieces: her photo, her closet and the crops cut from it.
    photoReads: photoReadRepo(db),
    styleAnalysis: styleAnalysisRepo(db),
    styleBrief: styleBriefRepo(db),
    frames: framesRepo(db),
    styling: stylingRepo(db),
    suggested: suggestedLooksRepo(db),
    // A stylist's look drawn on her (look_render, target 'stylist'; plan 2026-12-10).
    stylistFrames: stylistFramesRepo(db),
    // The look prompt's narrow door into her brief and memory (owned by the style memory): a rule
    // she says waits as a Robes-noticed line; each ask is a memory entry.
    lookPrompt: {
      notice: styleDnaRepo(db).notice,
      remember: styleMemoryRepo(db).record,
    },
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
export type SystemRepositories = ReturnType<typeof createSystemRepositories>;
export type { AdminActor } from './admin-reads';
export type { AssetKind, DiscardOutcome, RemoveAssetFiles } from './assets';
export type { ConsentAnswers } from './consents';
export type { FramedType, StoredFrame, StoredFrameStatus } from './frames';
export {
  heldItems,
  type InboxAction,
  type InboxItem,
  type InboxItemState,
  itemState,
  lineFields,
  PHOTO_READS_PER_RECEIPT,
} from './inbox';
export type { CreateJobInput, QuotaCost } from './jobs';
export type { CallRecord } from './ledger';
export {
  DraftsFull,
  LOOK_IMAGES_MAX,
  type LookFields,
  LookImagesFull,
  LookNeedsImage,
  type LookPieceInput,
  LookPiecesNotFound,
  type LookRole,
} from './looks';
export type { StoredModelPicks } from './model';
export { OVERNIGHT_LEASE_HOURS, OVERNIGHT_LOCAL_HOUR, overnightKey } from './overnight';
export { encodeCursor, type Page } from './paging';
export type { PieceAnalysis } from './piece-analysis';
export type { PieceFill } from './piece-fill';
export type { PlanSlot } from './plan';
export {
  EDITABLE_PROFILE_FIELDS,
  type FirstRunProgress,
  type OnboardingAnswers,
  type ProfilePatch,
} from './profiles';
export type { PushPlatform } from './push-tokens';
export type { SeedLanding, SeedPicture } from './seeds';
export { mintShareToken, type ShareSubject } from './shares';
export {
  type BriefList,
  type FactsPatch,
  type MemoryEntry,
  type MemoryEntryInput,
  type NoticedLine,
  PENDING_MAX,
  type PendingDraft,
  type PendingList,
  STRUCK_MAX,
  type TastePatch,
} from './style-dna';
export type { StyleOverrides } from './style-profile';
export {
  STYLIST_LOOKS_MAX,
  STYLIST_SET_SIZE,
  type StylistFrameClaim,
  type StylistLook,
  type StylistLookPatch,
  type StylistRackPiece,
  type StylistSet,
  type StylistSetWithLooks,
  stylingOf,
  stylistFrameKey,
} from './stylist';
export type { SuggestedSpec } from './suggested';
export type { TripLookToPin } from './trips';
export type { ListPiecesQuery, PieceFields, ReadPieceRow } from './wardrobe';
export type { WishFields } from './wishlist';
export { mintInboxAddress };
