import type { z } from 'zod';
import {
  AdminArtifact,
  AdminArtifactParams,
  AdminCall,
  AdminCallParams,
  AdminCosts,
  AdminCostsInput,
  AdminFeedbackPage,
  AdminFlag,
  AdminFlagParams,
  AdminFlags,
  AdminHealth,
  AdminMetrics,
  AdminMetricsInput,
  AdminUserDetail,
  AdminUserPage,
  AdminUserParams,
  AdminUserRecords,
  AuditPage,
  ListAdminFeedbackInput,
  ListAdminUsersInput,
  ListAuditInput,
  SetAdminFlagInput,
} from './admin';
import { AppVersions, AuthProviders, EmptyInput, HealthOutput } from './common';
import { Consents, DeleteTwinInput, UpdateConsentsInput } from './consents';
import {
  DecideInboxInput,
  ImportLinkInput,
  InboxAddress,
  InboxAddressStatus,
  InboxDecision,
  InboxEntry,
  InboxList,
  InboxListInput,
  InboxParams,
} from './inbox';
import { JOB_EVENT, JobIdParams, JobSnapshot, StartJobOutput } from './jobs';
import {
  CreateLookInput,
  GenerateLookInput,
  Idea,
  IdeaFrameParams,
  IdeaList,
  IdeaParams,
  ListIdeasInput,
  ListLooksInput,
  Look,
  LookAskInput,
  LookCoverInput,
  LookImageParams,
  LookPage,
  LookParams,
  LookPhotoInput,
  LookProposalParams,
  LookRobesInput,
  LookSet,
  LookSetParams,
  LookWearPage,
  PromptLookInput,
  RedrawLookInput,
  RestyleLookInput,
  SaveLookInput,
  SaveWayInput,
  UpdateLookInput,
  Wear,
  WearInput,
  WearParams,
} from './looks';
import {
  AnalyseStyleInput,
  CompleteOnboardingInput,
  DataExport,
  DataExportStatus,
  DeletionRequest,
  DeletionStatus,
  Features,
  Me,
  Model,
  OnboardingComplete,
  Palette,
  PushTokenParams,
  RegisterPushTokenInput,
  ReportClientErrorInput,
  RequestDeletionInput,
  SaveOnboardingInput,
  StyleOverrides,
  StyleProfile,
  UpdateLocationInput,
  UpdateMeInput,
  UpdateModelInput,
} from './me';
import {
  Asset,
  AssetParams,
  CreateLiftInput,
  CreateLiftOutput,
  CreateUploadInput,
  CreateUploadOutput,
  MediaSession,
} from './media';
import { DismissNotificationInput, Notifications } from './notifications';
import { JoinWaitlistInput, Ok, OneClickUnsubInput, UnsubParams } from './notify';
import {
  FilePieceInput,
  FileReadInput,
  FileReadOutput,
  LookFromPhotoInput,
  PhotoReadParams,
  ReadCrops,
  StartPhotoReadInput,
} from './photo-reads';
import {
  DayName,
  DayPlace,
  DayPlaceInput,
  GetPlanInput,
  NameDayInput,
  PinLookInput,
  PinnedEntries,
  PlaceHits,
  PlaceSearchInput,
  Plan,
  PlanDayParams,
  PlanEntry,
  PlanEntryParams,
  SetOotdInput,
  UpdatePlanEntryInput,
} from './plan';
import { CreateShareInput, Share, SharedLook, ShareParams } from './shares';
import { ShopItem, ShopProductParams, ShopResults, ShopSearchInput, ShopWishInput } from './shop';
import {
  PatchStylistLookInput,
  SendStylistSetInput,
  StylistBench,
  StylistClaim,
  StylistFrameOutput,
  StylistLinkInput,
  StylistLinkParams,
  StylistLinkPiece,
  StylistLinkStarted,
  StylistLook,
  StylistLookParams,
  StylistMembers,
  StylistPhoto,
  StylistPhotoInput,
  StylistPhotoParams,
  StylistSent,
  StylistSetParams,
  StylistStyle,
  StylistUserParams,
} from './stylist';
import { TagList, TagParams } from './tags';
import {
  DailyItemParams,
  DailyLook,
  DailyLookParams,
  DayCard,
  HomeLater,
  HomeLaterInput,
  SaveDailyLookInput,
  Today,
  TodayGenerateInput,
  TodayWeather,
  TodayWeatherInput,
} from './today';
import { PinnedTrip, PlanTripInput, Trip, TripList, TripParams } from './travel';
import {
  AddBriefLineInput,
  BriefLineParams,
  ChooseSeasonInput,
  RecordMemoryInput,
  StyleDna,
  UpdateStyleDnaInput,
} from './twin';
import {
  BatchPiecesInput,
  BatchPiecesOutput,
  CreatePieceInput,
  CreateWishInput,
  Deleted,
  ListPiecesInput,
  ListWishesInput,
  Piece,
  PiecePage,
  PieceParams,
  PiecePhotoInput,
  PieceRotateInput,
  PieceRotateOutput,
  PieceWearPage,
  UpdatePieceInput,
  UpdateWishInput,
  WardrobeBox,
  WardrobeSummary,
  WardrobeSummaryInput,
  Wish,
  WishPage,
  WishParams,
} from './wardrobe';

export const API_BASE_PATH = '/api/v1';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type RouteAuth = 'public' | 'user' | 'admin' | 'stylist';

export interface JsonRouteDef {
  method: HttpMethod;
  // Relative to API_BASE_PATH; `:name` segments are filled from `params`.
  path: `/${string}`;
  auth: RouteAuth;
  params?: z.ZodType;
  // Query string for GET/DELETE, JSON body otherwise.
  input: z.ZodType;
  output: z.ZodType;
  // Creating/spending POSTs: clients send an Idempotency-Key (docs/api.md §2).
  idempotent?: true;
  sse?: never;
}

export interface SseRouteDef {
  method: 'GET';
  path: `/${string}`;
  auth: Exclude<RouteAuth, 'public'>;
  params?: z.ZodType;
  sse: true;
  // Event name → payload schema of its `data`.
  events: Record<string, z.ZodType>;
}

export type RouteDef = JsonRouteDef | SseRouteDef;

// One entry per /api/v1 handler; route-contract.test.ts keeps this and the route.ts files in sync.
export const routes = {
  'health.get': {
    method: 'GET',
    path: '/health',
    auth: 'public',
    input: EmptyInput,
    output: HealthOutput,
  },
  'me.get': { method: 'GET', path: '/me', auth: 'user', input: EmptyInput, output: Me },
  'me.update': { method: 'PATCH', path: '/me', auth: 'user', input: UpdateMeInput, output: Me },
  'me.features': {
    method: 'GET',
    path: '/me/features',
    auth: 'user',
    input: EmptyInput,
    output: Features,
  },
  // The eight-step flow as she goes (onboarding PRD): where she is, and on Brands her answers.
  'me.onboarding.save': {
    method: 'PATCH',
    path: '/me/onboarding',
    auth: 'user',
    input: SaveOnboardingInput,
    output: Ok,
  },
  'me.onboarding.complete': {
    method: 'POST',
    path: '/me/onboarding/complete',
    auth: 'user',
    input: CompleteOnboardingInput,
    output: OnboardingComplete,
  },
  // Her device location, after she allowed it: rounded, named and kept as her home for the weather.
  'me.location': {
    method: 'POST',
    path: '/me/location',
    auth: 'user',
    input: UpdateLocationInput,
    output: Ok,
  },
  // Later on a home step: it stands down for a day.
  'me.home.later': {
    method: 'POST',
    path: '/me/home/later',
    auth: 'user',
    input: HomeLaterInput,
    output: HomeLater,
  },
  // The bell: its cards and the older items, computed on each read.
  'notifications.list': {
    method: 'GET',
    path: '/me/notifications',
    auth: 'user',
    input: EmptyInput,
    output: Notifications,
  },
  // Naturally idempotent: dismissing a dismissed item changes nothing.
  'notifications.dismiss': {
    method: 'POST',
    path: '/me/notifications/dismiss',
    auth: 'user',
    input: DismissNotificationInput,
    output: Ok,
  },
  // She opened the sheet: what it shows stops lighting the dot. Naturally idempotent.
  'notifications.seen': {
    method: 'POST',
    path: '/me/notifications/seen',
    auth: 'user',
    input: EmptyInput,
    output: Ok,
  },
  'me.deletion.get': {
    method: 'GET',
    path: '/me/deletion',
    auth: 'user',
    input: EmptyInput,
    output: DeletionStatus,
  },
  // Naturally idempotent: a repeat request returns the first one.
  'me.deletion.request': {
    method: 'POST',
    path: '/me/deletion',
    auth: 'user',
    input: RequestDeletionInput,
    output: DeletionRequest,
  },
  'me.model.get': {
    method: 'GET',
    path: '/me/model',
    auth: 'user',
    input: EmptyInput,
    output: Model,
  },
  // Files the model she sees and starts drawing its portrait if nobody has yet.
  'me.model.update': {
    method: 'PATCH',
    path: '/me/model',
    auth: 'user',
    input: UpdateModelInput,
    output: Model,
  },
  // Draws her twin when what it is drawn from has changed since the last; asked when she leaves a
  // twin screen, never per tap. Naturally idempotent per key.
  'me.model.twin': {
    method: 'POST',
    path: '/me/model/twin',
    auth: 'user',
    input: EmptyInput,
    output: Model,
  },
  // Deletes her digital twin: every close-up, every twin drawn, what Robes read from them and the
  // facts it is drawn from, and her yes to the twin (`source` records where she withdrew it).
  // Her looks stay. Idempotent: with nothing on file it changes nothing more.
  'me.model.twin.delete': {
    method: 'DELETE',
    path: '/me/model/twin',
    auth: 'user',
    input: DeleteTwinInput,
    output: Model,
  },
  // "See it on me": naturally idempotent per model, rack and picture note. `note` (D21) writes her
  // picture note first and draws again even when nothing else changed.
  'looks.renderOnModel': {
    method: 'POST',
    path: '/looks/:id/render',
    auth: 'user',
    params: LookParams,
    input: RedrawLookInput,
    output: StartJobOutput,
  },
  'me.style.get': {
    method: 'GET',
    path: '/me/style',
    auth: 'user',
    input: EmptyInput,
    output: StyleProfile,
  },
  'me.style.analyse': {
    method: 'POST',
    path: '/me/style/analyse',
    auth: 'user',
    input: AnalyseStyleInput,
    output: StartJobOutput,
    idempotent: true,
  },
  'me.style.overrides': {
    method: 'PATCH',
    path: '/me/style/overrides',
    auth: 'user',
    input: StyleOverrides,
    output: StyleProfile,
  },
  // Your colours and Your prints: Avoid · No view · Love, saved whole on each change.
  'me.style.palette': {
    method: 'PUT',
    path: '/me/style/palette',
    auth: 'user',
    input: Palette,
    output: StyleProfile,
  },
  // A season she chose by hand: that season's catalog read, no model call (legacy 2026-10-08).
  'me.style.season': {
    method: 'PUT',
    path: '/me/style/season',
    auth: 'user',
    input: ChooseSeasonInput,
    output: StyleProfile,
  },
  // You › Style Profile: Style DNA, the facts and the brief in her words.
  'me.dna.get': {
    method: 'GET',
    path: '/me/dna',
    auth: 'user',
    input: EmptyInput,
    output: StyleDna,
  },
  'me.dna.update': {
    method: 'PATCH',
    path: '/me/dna',
    auth: 'user',
    input: UpdateStyleDnaInput,
    output: StyleDna,
  },
  // Naturally idempotent: a line that already stands is not added twice.
  'me.dna.lines.add': {
    method: 'POST',
    path: '/me/dna/lines',
    auth: 'user',
    input: AddBriefLineInput,
    output: StyleDna,
  },
  'me.dna.lines.remove': {
    method: 'DELETE',
    path: '/me/dna/lines/:id',
    auth: 'user',
    params: BriefLineParams,
    input: EmptyInput,
    output: StyleDna,
  },
  'me.dna.observations.keep': {
    method: 'POST',
    path: '/me/dna/observations/:id/keep',
    auth: 'user',
    params: BriefLineParams,
    input: EmptyInput,
    output: StyleDna,
  },
  'me.dna.observations.dismiss': {
    method: 'POST',
    path: '/me/dna/observations/:id/dismiss',
    auth: 'user',
    params: BriefLineParams,
    input: EmptyInput,
    output: StyleDna,
  },
  // Robes reads her wardrobe for the brief (a job); what it noticed lands as observations.
  'me.dna.read': {
    method: 'POST',
    path: '/me/dna/read',
    auth: 'user',
    input: EmptyInput,
    output: StartJobOutput,
    idempotent: true,
  },
  // A verdict, a swap or an ask from another surface joins the memory every prompt reads.
  'me.memory.record': {
    method: 'POST',
    path: '/me/memory',
    auth: 'user',
    input: RecordMemoryInput,
    output: Ok,
  },
  'me.exports.get': {
    method: 'GET',
    path: '/me/exports',
    auth: 'user',
    input: EmptyInput,
    output: DataExportStatus,
  },
  // Naturally idempotent: a request from the last day is returned instead of a new one.
  'me.exports.request': {
    method: 'POST',
    path: '/me/exports',
    auth: 'user',
    input: EmptyInput,
    output: DataExport,
  },
  // Naturally idempotent: upsert by token.
  'me.pushTokens.register': {
    method: 'PUT',
    path: '/me/push-tokens',
    auth: 'user',
    input: RegisterPushTokenInput,
    output: Ok,
  },
  // Native diagnostics: logged server-side, nothing stored.
  'me.clientErrors.report': {
    method: 'POST',
    path: '/me/client-errors',
    auth: 'user',
    input: ReportClientErrorInput,
    output: Ok,
  },
  'me.pushTokens.revoke': {
    method: 'DELETE',
    path: '/me/push-tokens/:token',
    auth: 'user',
    params: PushTokenParams,
    input: EmptyInput,
    output: Deleted,
  },
  'me.consents.get': {
    method: 'GET',
    path: '/me/consents',
    auth: 'user',
    input: EmptyInput,
    output: Consents,
  },
  'me.consents.update': {
    method: 'POST',
    path: '/me/consents',
    auth: 'user',
    input: UpdateConsentsInput,
    output: Consents,
  },
  // Her tags, shared by her looks and pieces (tags cleanup, 26 Nov): the list with what carries
  // each, and a delete that takes a tag off everything it was on.
  'tags.list': {
    method: 'GET',
    path: '/tags',
    auth: 'user',
    input: EmptyInput,
    output: TagList,
  },
  'tags.delete': {
    method: 'DELETE',
    path: '/tags/:id',
    auth: 'user',
    params: TagParams,
    input: EmptyInput,
    output: Deleted,
  },
  'wardrobe.list': {
    method: 'GET',
    path: '/wardrobe/items',
    auth: 'user',
    input: ListPiecesInput,
    output: PiecePage,
  },
  'wardrobe.summary': {
    method: 'GET',
    path: '/wardrobe/summary',
    auth: 'user',
    input: WardrobeSummaryInput,
    output: WardrobeSummary,
  },
  'wardrobe.box': {
    method: 'GET',
    path: '/wardrobe/box',
    auth: 'user',
    input: EmptyInput,
    output: WardrobeBox,
  },
  'wardrobe.create': {
    method: 'POST',
    path: '/wardrobe/items',
    auth: 'user',
    input: CreatePieceInput,
    output: Piece,
  },
  'wardrobe.get': {
    method: 'GET',
    path: '/wardrobe/items/:id',
    auth: 'user',
    params: PieceParams,
    input: EmptyInput,
    output: Piece,
  },
  'wardrobe.wears': {
    method: 'GET',
    path: '/wardrobe/items/:id/wears',
    auth: 'user',
    params: PieceParams,
    input: EmptyInput,
    output: PieceWearPage,
  },
  'wardrobe.update': {
    method: 'PATCH',
    path: '/wardrobe/items/:id',
    auth: 'user',
    params: PieceParams,
    input: UpdatePieceInput,
    output: Piece,
  },
  // Change photo: her new photograph replaces the piece's; what Robes read from it stays hers.
  'wardrobe.photo': {
    method: 'POST',
    path: '/wardrobe/items/:id/photo',
    auth: 'user',
    params: PieceParams,
    input: PiecePhotoInput,
    output: Piece,
  },
  // Rotate: a sideways photograph turned upright, by RenditionFn, and never read again.
  'wardrobe.rotate': {
    method: 'POST',
    path: '/wardrobe/items/:id/rotate',
    auth: 'user',
    params: PieceParams,
    input: PieceRotateInput,
    output: PieceRotateOutput,
  },
  // Try again (audit F3): a piece Robes couldn't read goes back to reading; its photo is read anew.
  'wardrobe.reread': {
    method: 'POST',
    path: '/wardrobe/items/:id/read',
    auth: 'user',
    params: PieceParams,
    input: EmptyInput,
    output: Piece,
  },
  'wardrobe.delete': {
    method: 'DELETE',
    path: '/wardrobe/items/:id',
    auth: 'user',
    params: PieceParams,
    input: EmptyInput,
    output: Deleted,
  },
  'wardrobe.restore': {
    method: 'POST',
    path: '/wardrobe/items/:id/restore',
    auth: 'user',
    params: PieceParams,
    input: EmptyInput,
    output: Piece,
  },
  // Naturally idempotent: re-sending the same photos returns the pieces already made.
  'wardrobe.batch': {
    method: 'POST',
    path: '/wardrobe/items/batch',
    auth: 'user',
    input: BatchPiecesInput,
    output: BatchPiecesOutput,
  },
  // Several pieces from one photograph: the read is a job; its id addresses the answers.
  'photoReads.start': {
    method: 'POST',
    path: '/wardrobe/photo-reads',
    auth: 'user',
    input: StartPhotoReadInput,
    output: StartJobOutput,
    idempotent: true,
  },
  // Naturally idempotent: each piece of a read files once.
  'photoReads.file': {
    method: 'POST',
    path: '/wardrobe/photo-reads/:id/file',
    auth: 'user',
    params: PhotoReadParams,
    input: FileReadInput,
    output: FileReadOutput,
  },
  // Naturally idempotent: a piece of a read files once.
  'photoReads.piece': {
    method: 'POST',
    path: '/wardrobe/photo-reads/:id/pieces',
    auth: 'user',
    params: PhotoReadParams,
    input: FilePieceInput,
    output: Piece,
  },
  // Naturally idempotent: a piece of a read becomes one wish (its crop is the key).
  'photoReads.wish': {
    method: 'POST',
    path: '/wardrobe/photo-reads/:id/wishes',
    auth: 'user',
    params: PhotoReadParams,
    input: FilePieceInput,
    output: Wish,
  },
  'photoReads.look': {
    method: 'POST',
    path: '/wardrobe/photo-reads/:id/look',
    auth: 'user',
    params: PhotoReadParams,
    input: LookFromPhotoInput,
    output: Look,
  },
  'photoReads.crops': {
    method: 'GET',
    path: '/wardrobe/photo-reads/:id/crops',
    auth: 'user',
    params: PhotoReadParams,
    input: EmptyInput,
    output: ReadCrops,
  },
  'wishlist.list': {
    method: 'GET',
    path: '/wishlist/items',
    auth: 'user',
    input: ListWishesInput,
    output: WishPage,
  },
  'wishlist.create': {
    method: 'POST',
    path: '/wishlist/items',
    auth: 'user',
    input: CreateWishInput,
    output: Wish,
  },
  'wishlist.get': {
    method: 'GET',
    path: '/wishlist/items/:id',
    auth: 'user',
    params: WishParams,
    input: EmptyInput,
    output: Wish,
  },
  'wishlist.update': {
    method: 'PATCH',
    path: '/wishlist/items/:id',
    auth: 'user',
    params: WishParams,
    input: UpdateWishInput,
    output: Wish,
  },
  'wishlist.delete': {
    method: 'DELETE',
    path: '/wishlist/items/:id',
    auth: 'user',
    params: WishParams,
    input: EmptyInput,
    output: Deleted,
  },
  'wishlist.restore': {
    method: 'POST',
    path: '/wishlist/items/:id/restore',
    auth: 'user',
    params: WishParams,
    input: EmptyInput,
    output: Wish,
  },
  // "I bought this": naturally idempotent — a promoted wish is gone, so a repeat is a 404.
  'wishlist.promote': {
    method: 'POST',
    path: '/wishlist/items/:id/promote',
    auth: 'user',
    params: WishParams,
    input: EmptyInput,
    output: Piece,
  },
  'looks.list': {
    method: 'GET',
    path: '/looks',
    auth: 'user',
    input: ListLooksInput,
    output: LookPage,
  },
  'looks.create': {
    method: 'POST',
    path: '/looks',
    auth: 'user',
    input: CreateLookInput,
    output: Look,
  },
  'looks.get': {
    method: 'GET',
    path: '/looks/:id',
    auth: 'user',
    params: LookParams,
    input: EmptyInput,
    output: Look,
  },
  'looks.update': {
    method: 'PATCH',
    path: '/looks/:id',
    auth: 'user',
    params: LookParams,
    input: UpdateLookInput,
    output: Look,
  },
  'looks.delete': {
    method: 'DELETE',
    path: '/looks/:id',
    auth: 'user',
    params: LookParams,
    input: EmptyInput,
    output: Deleted,
  },
  'looks.restore': {
    method: 'POST',
    path: '/looks/:id/restore',
    auth: 'user',
    params: LookParams,
    input: EmptyInput,
    output: Look,
  },
  // "Save as new": a copy with her edits, linked to its origin.
  'looks.variant': {
    method: 'POST',
    path: '/looks/:id/variants',
    auth: 'user',
    params: LookParams,
    input: UpdateLookInput,
    output: Look,
    idempotent: true,
  },
  // The look's own record: every wear, newest first.
  'looks.wears': {
    method: 'GET',
    path: '/looks/:id/wears',
    auth: 'user',
    params: LookParams,
    input: EmptyInput,
    output: LookWearPage,
  },
  // Her photograph of the look she wore, kept alongside Robes' own picture of it.
  'looks.photo': {
    method: 'POST',
    path: '/looks/:id/photo',
    auth: 'user',
    params: LookParams,
    input: LookPhotoInput,
    output: Look,
  },
  // Find the pieces (Capture PRD 1c.5): the look's own photograph read for what she is wearing.
  // The read is a job; its pieces land on the rack as rows she matches, adds or removes.
  'looks.findPieces': {
    method: 'POST',
    path: '/looks/:id/pieces/find',
    auth: 'user',
    params: LookParams,
    input: EmptyInput,
    output: StartJobOutput,
    idempotent: true,
  },
  // The image stack (D13): any number of her photographs, the one in front leading the look.
  'looks.images.add': {
    method: 'POST',
    path: '/looks/:id/images',
    auth: 'user',
    params: LookParams,
    input: LookPhotoInput,
    output: Look,
  },
  'looks.images.remove': {
    method: 'DELETE',
    path: '/looks/:id/images/:imageId',
    auth: 'user',
    params: LookImageParams,
    input: EmptyInput,
    output: Look,
  },
  'looks.images.cover': {
    method: 'POST',
    path: '/looks/:id/images/cover',
    auth: 'user',
    params: LookParams,
    input: LookCoverInput,
    output: Look,
  },
  // Robes' picture hidden from the stack, or shown again (D19); any redraw shows it again.
  'looks.images.robes': {
    method: 'POST',
    path: '/looks/:id/images/robes',
    auth: 'user',
    params: LookParams,
    input: LookRobesInput,
    output: Look,
  },
  // Naturally idempotent: one wear per look per day.
  'looks.wear': {
    method: 'POST',
    path: '/looks/:id/wears',
    auth: 'user',
    params: LookParams,
    input: WearInput,
    output: Wear,
  },
  'looks.unwear': {
    method: 'DELETE',
    path: '/looks/:id/wears/:date',
    auth: 'user',
    params: WearParams,
    input: EmptyInput,
    output: Deleted,
  },
  'looks.generate': {
    method: 'POST',
    path: '/looks/generate',
    auth: 'user',
    input: GenerateLookInput,
    output: StartJobOutput,
    idempotent: true,
  },
  'looks.ideas.list': {
    method: 'GET',
    path: '/looks/ideas',
    auth: 'user',
    input: ListIdeasInput,
    output: IdeaList,
  },
  'looks.ideas.get': {
    method: 'GET',
    path: '/looks/ideas/:id',
    auth: 'user',
    params: IdeaParams,
    input: EmptyInput,
    output: Idea,
  },
  'looks.ideas.save': {
    method: 'POST',
    path: '/looks/ideas/:id/save',
    auth: 'user',
    params: IdeaParams,
    input: EmptyInput,
    output: Idea,
  },
  // Render one deferred frame on demand; naturally idempotent like today.looks.render.
  'looks.ideas.render': {
    method: 'POST',
    path: '/looks/ideas/:id/frames/:idx',
    auth: 'user',
    params: IdeaFrameParams,
    input: EmptyInput,
    output: StartJobOutput,
  },
  'looks.ideas.saveWay': {
    method: 'POST',
    path: '/looks/ideas/:id/looks',
    auth: 'user',
    params: IdeaParams,
    input: SaveWayInput,
    output: Look,
    idempotent: true,
  },
  'looks.ideas.delete': {
    method: 'DELETE',
    path: '/looks/ideas/:id',
    auth: 'user',
    params: IdeaParams,
    input: EmptyInput,
    output: Deleted,
  },
  // Suggested or draft → saved (Save to lookbook, or a draft's Save).
  'looks.save': {
    method: 'POST',
    path: '/looks/:id/save',
    auth: 'user',
    params: LookParams,
    input: SaveLookInput,
    output: Look,
  },
  // The heart on one piece to find: filed to her wishlist as Save files it (photo, price, link).
  'looks.proposals.wish': {
    method: 'POST',
    path: '/looks/:id/proposals/:key/wish',
    auth: 'user',
    params: LookProposalParams,
    input: EmptyInput,
    output: Look,
  },
  // A new look in her words: one draft for the day, in the diary's slot (plan 2026-11-03).
  'looks.prompt': {
    method: 'POST',
    path: '/looks/prompt',
    auth: 'user',
    input: PromptLookInput,
    output: StartJobOutput,
    idempotent: true,
  },
  // ↻ on a suggested look: Robes re-writes that one look in place.
  'looks.restyle': {
    method: 'POST',
    path: '/looks/:id/restyle',
    auth: 'user',
    params: LookParams,
    input: RestyleLookInput,
    output: StartJobOutput,
    idempotent: true,
  },
  // Robes' frame for the rack as it stands (drawn on first open, re-drawn after an edit);
  // naturally idempotent like a render on her model, and takes her picture note the same way.
  'looks.frame': {
    method: 'POST',
    path: '/looks/:id/frame',
    auth: 'user',
    params: LookParams,
    input: RedrawLookInput,
    output: StartJobOutput,
  },
  // The look prompt: her words read against the rack she sent; the edit lands as job output.
  'looks.ask': {
    method: 'POST',
    path: '/looks/:id/ask',
    auth: 'user',
    params: LookParams,
    input: LookAskInput,
    output: StartJobOutput,
    idempotent: true,
  },
  'looks.sets.get': {
    method: 'GET',
    path: '/looks/sets/:id',
    auth: 'user',
    params: LookSetParams,
    input: EmptyInput,
    output: LookSet,
  },
  'today.get': { method: 'GET', path: '/today', auth: 'user', input: EmptyInput, output: Today },
  'today.weather': {
    method: 'GET',
    path: '/today/weather',
    auth: 'user',
    input: TodayWeatherInput,
    output: TodayWeather,
  },
  'today.generate': {
    method: 'POST',
    path: '/today/generate',
    auth: 'user',
    input: TodayGenerateInput,
    output: StartJobOutput,
    idempotent: true,
  },
  'today.looks.get': {
    method: 'GET',
    path: '/today/looks/:id',
    auth: 'user',
    params: DailyLookParams,
    input: EmptyInput,
    output: DailyLook,
  },
  // Render one deferred item frame on demand; naturally idempotent (a ready or rendering frame
  // returns its job instead of spending again).
  'today.looks.render': {
    method: 'POST',
    path: '/today/looks/:id/items/:idx/render',
    auth: 'user',
    params: DailyItemParams,
    input: EmptyInput,
    output: StartJobOutput,
  },
  'today.looks.save': {
    method: 'POST',
    path: '/today/looks/:id/save',
    auth: 'user',
    params: DailyLookParams,
    input: SaveDailyLookInput,
    output: Look,
  },
  'travel.plan': {
    method: 'POST',
    path: '/travel/plan',
    auth: 'user',
    input: PlanTripInput,
    output: StartJobOutput,
    idempotent: true,
  },
  'trips.list': {
    method: 'GET',
    path: '/trips',
    auth: 'user',
    input: EmptyInput,
    output: TripList,
  },
  'trips.get': {
    method: 'GET',
    path: '/trips/:id',
    auth: 'user',
    params: TripParams,
    input: EmptyInput,
    output: Trip,
  },
  // Naturally idempotent: a pinned trip returns the looks it already pinned.
  'trips.pin': {
    method: 'POST',
    path: '/trips/:id/pin',
    auth: 'user',
    params: TripParams,
    input: EmptyInput,
    output: PinnedTrip,
  },
  'trips.delete': {
    method: 'DELETE',
    path: '/trips/:id',
    auth: 'user',
    params: TripParams,
    input: EmptyInput,
    output: Deleted,
  },
  'trips.restore': {
    method: 'POST',
    path: '/trips/:id/restore',
    auth: 'user',
    params: TripParams,
    input: EmptyInput,
    output: Deleted,
  },
  'plan.get': { method: 'GET', path: '/plan', auth: 'user', input: GetPlanInput, output: Plan },
  // Naturally idempotent: a look already on a day and slot keeps its entry.
  'plan.pin': {
    method: 'POST',
    path: '/plan/looks/:id/days',
    auth: 'user',
    params: LookParams,
    input: PinLookInput,
    output: PinnedEntries,
  },
  'plan.update': {
    method: 'PATCH',
    path: '/plan/entries/:id',
    auth: 'user',
    params: PlanEntryParams,
    input: UpdatePlanEntryInput,
    output: PlanEntry,
  },
  'plan.unpin': {
    method: 'DELETE',
    path: '/plan/entries/:id',
    auth: 'user',
    params: PlanEntryParams,
    input: EmptyInput,
    output: Deleted,
  },
  'plan.nameDay': {
    method: 'PUT',
    path: '/plan/days/:date/name',
    auth: 'user',
    params: PlanDayParams,
    input: NameDayInput,
    output: DayName,
  },
  'plan.restore': {
    method: 'POST',
    path: '/plan/entries/:id/restore',
    auth: 'user',
    params: PlanEntryParams,
    input: EmptyInput,
    output: Deleted,
  },
  // Make a look the day's OOTD (position 0); the day's entries come back in their new order.
  'plan.ootd': {
    method: 'PUT',
    path: '/plan/days/:date/ootd',
    auth: 'user',
    params: PlanDayParams,
    input: SetOotdInput,
    output: PinnedEntries,
  },
  // One day as the Diary's day card draws it: Home's day, for any date.
  'plan.day': {
    method: 'GET',
    path: '/plan/days/:date',
    auth: 'user',
    params: PlanDayParams,
    input: EmptyInput,
    output: DayCard,
  },
  // Where she is on a day (the prompt's place chip); null clears it back to home.
  'plan.place': {
    method: 'PUT',
    path: '/plan/days/:date/place',
    auth: 'user',
    params: PlanDayParams,
    input: DayPlaceInput,
    output: DayPlace,
  },
  // The place picker: cities by name, with the day's weather at each.
  'places.search': {
    method: 'GET',
    path: '/places',
    auth: 'user',
    input: PlaceSearchInput,
    output: PlaceHits,
  },
  // The Shop's search: pieces to buy for her words, within her investment level.
  'shop.search': {
    method: 'GET',
    path: '/shop/search',
    auth: 'user',
    input: ShopSearchInput,
    output: ShopResults,
  },
  // One Shop piece, read again from the catalogue: its page (photo, price, the shop's link).
  'shop.product': {
    method: 'GET',
    path: '/shop/products/:id',
    auth: 'user',
    params: ShopProductParams,
    input: EmptyInput,
    output: ShopItem,
  },
  // The heart on a Shop piece: filed to her wishlist from the catalogue's own record of it.
  // Naturally idempotent (a piece on her list is filed once), so it is marked idempotent for the
  // client's retries alone: a lost answer or a busy catalogue is tried again, and a retry of a
  // save that landed returns the same wish. The server reads no Idempotency-Key here.
  'shop.wish': {
    method: 'POST',
    path: '/shop/wishes',
    auth: 'user',
    input: ShopWishInput,
    output: Wish,
    idempotent: true,
  },
  // Naturally idempotent: sharing a look again returns its existing link.
  'shares.create': {
    method: 'POST',
    path: '/shares',
    auth: 'user',
    input: CreateShareInput,
    output: Share,
  },
  'shares.revoke': {
    method: 'DELETE',
    path: '/shares/:token',
    auth: 'user',
    params: ShareParams,
    input: EmptyInput,
    output: Deleted,
  },
  'public.shares.get': {
    method: 'GET',
    path: '/public/shares/:token',
    auth: 'public',
    params: ShareParams,
    input: EmptyInput,
    output: SharedLook,
  },
  'public.authProviders': {
    method: 'GET',
    path: '/public/auth-providers',
    auth: 'public',
    input: EmptyInput,
    output: AuthProviders,
  },
  'public.appVersions': {
    method: 'GET',
    path: '/public/app-versions',
    auth: 'public',
    input: EmptyInput,
    output: AppVersions,
  },
  'public.waitlist.join': {
    method: 'POST',
    path: '/public/waitlist',
    auth: 'public',
    input: JoinWaitlistInput,
    output: Ok,
  },
  'public.unsub': {
    method: 'POST',
    path: '/public/unsub/:token',
    auth: 'public',
    params: UnsubParams,
    input: OneClickUnsubInput,
    output: Ok,
  },
  'admin.users.list': {
    method: 'GET',
    path: '/admin/users',
    auth: 'admin',
    input: ListAdminUsersInput,
    output: AdminUserPage,
  },
  'admin.users.get': {
    method: 'GET',
    path: '/admin/users/:id',
    auth: 'admin',
    params: AdminUserParams,
    input: EmptyInput,
    output: AdminUserDetail,
  },
  'admin.users.records': {
    method: 'GET',
    path: '/admin/users/:id/records',
    auth: 'admin',
    params: AdminUserParams,
    input: EmptyInput,
    output: AdminUserRecords,
  },
  // The styling workbench (plan 2026-12-10-stylist-first-looks §6): admins and stylists.
  'stylist.members': {
    method: 'GET',
    path: '/admin/styling/members',
    auth: 'stylist',
    input: EmptyInput,
    output: StylistMembers,
  },
  'stylist.sent': {
    method: 'GET',
    path: '/admin/styling/sent',
    auth: 'stylist',
    input: EmptyInput,
    output: StylistSent,
  },
  'stylist.claim': {
    method: 'POST',
    path: '/admin/styling/:userId/claim',
    auth: 'stylist',
    params: StylistUserParams,
    input: EmptyInput,
    output: StylistClaim,
  },
  'stylist.style': {
    method: 'GET',
    path: '/admin/styling/:userId/style',
    auth: 'stylist',
    params: StylistUserParams,
    input: EmptyInput,
    output: StylistStyle,
  },
  'stylist.sets.get': {
    method: 'GET',
    path: '/admin/styling/sets/:setId',
    auth: 'stylist',
    params: StylistSetParams,
    input: EmptyInput,
    output: StylistBench,
  },
  'stylist.sets.shop': {
    method: 'GET',
    path: '/admin/styling/sets/:setId/shop',
    auth: 'stylist',
    params: StylistSetParams,
    input: ShopSearchInput,
    output: ShopResults,
  },
  'stylist.sets.send': {
    method: 'POST',
    path: '/admin/styling/sets/:setId/send',
    auth: 'stylist',
    params: StylistSetParams,
    input: SendStylistSetInput,
    output: StylistBench,
  },
  'stylist.sets.addLook': {
    method: 'POST',
    path: '/admin/styling/sets/:setId/looks',
    auth: 'stylist',
    params: StylistSetParams,
    input: EmptyInput,
    output: StylistBench,
  },
  'stylist.photos.create': {
    method: 'POST',
    path: '/admin/styling/sets/:setId/photos',
    auth: 'stylist',
    params: StylistSetParams,
    input: StylistPhotoInput,
    output: CreateUploadOutput,
  },
  'stylist.photos.complete': {
    method: 'POST',
    path: '/admin/styling/sets/:setId/photos/:assetId/complete',
    auth: 'stylist',
    params: StylistPhotoParams,
    input: EmptyInput,
    output: StylistPhoto,
  },
  'stylist.photos.get': {
    method: 'GET',
    path: '/admin/styling/sets/:setId/photos/:assetId',
    auth: 'stylist',
    params: StylistPhotoParams,
    input: EmptyInput,
    output: StylistPhoto,
  },
  'stylist.links.create': {
    method: 'POST',
    path: '/admin/styling/sets/:setId/links',
    auth: 'stylist',
    params: StylistSetParams,
    input: StylistLinkInput,
    output: StylistLinkStarted,
  },
  'stylist.links.get': {
    method: 'GET',
    path: '/admin/styling/sets/:setId/links/:jobId',
    auth: 'stylist',
    params: StylistLinkParams,
    input: EmptyInput,
    output: StylistLinkPiece,
  },
  'stylist.sets.abandon': {
    method: 'POST',
    path: '/admin/styling/sets/:setId/abandon',
    auth: 'stylist',
    params: StylistSetParams,
    input: EmptyInput,
    output: Ok,
  },
  'stylist.looks.update': {
    method: 'PATCH',
    path: '/admin/styling/looks/:id',
    auth: 'stylist',
    params: StylistLookParams,
    input: PatchStylistLookInput,
    output: StylistLook,
  },
  'stylist.looks.frame': {
    method: 'POST',
    path: '/admin/styling/looks/:id/frame',
    auth: 'stylist',
    params: StylistLookParams,
    input: EmptyInput,
    output: StylistFrameOutput,
  },
  'admin.generations.get': {
    method: 'GET',
    path: '/admin/generations/:id',
    auth: 'admin',
    params: AdminCallParams,
    input: EmptyInput,
    output: AdminCall,
  },
  'admin.feedback': {
    method: 'GET',
    path: '/admin/feedback',
    auth: 'admin',
    input: ListAdminFeedbackInput,
    output: AdminFeedbackPage,
  },
  'admin.artifacts.get': {
    method: 'GET',
    path: '/admin/artifacts/:id',
    auth: 'admin',
    params: AdminArtifactParams,
    input: EmptyInput,
    output: AdminArtifact,
  },
  'admin.health': {
    method: 'GET',
    path: '/admin/health',
    auth: 'admin',
    input: EmptyInput,
    output: AdminHealth,
  },
  'admin.costs': {
    method: 'GET',
    path: '/admin/costs',
    auth: 'admin',
    input: AdminCostsInput,
    output: AdminCosts,
  },
  'admin.metrics': {
    method: 'GET',
    path: '/admin/metrics',
    auth: 'admin',
    input: AdminMetricsInput,
    output: AdminMetrics,
  },
  'admin.flags.list': {
    method: 'GET',
    path: '/admin/flags',
    auth: 'admin',
    input: EmptyInput,
    output: AdminFlags,
  },
  'admin.flags.set': {
    method: 'PATCH',
    path: '/admin/flags/:key',
    auth: 'admin',
    params: AdminFlagParams,
    input: SetAdminFlagInput,
    output: AdminFlag,
  },
  'admin.audit': {
    method: 'GET',
    path: '/admin/audit',
    auth: 'admin',
    input: ListAuditInput,
    output: AuditPage,
  },
  // Forwarded receipts only; `count` is the pieces they hold.
  'inbox.list': {
    method: 'GET',
    path: '/inbox',
    auth: 'user',
    input: InboxListInput,
    output: InboxList,
  },
  // One held entry of any source (Review opens a pasted link here); 404 once decided.
  'inbox.get': {
    method: 'GET',
    path: '/inbox/:id',
    auth: 'user',
    params: InboxParams,
    input: EmptyInput,
    output: InboxEntry,
  },
  // Naturally idempotent: a decided row isn't decided again.
  'inbox.decide': {
    method: 'POST',
    path: '/inbox/:id/decide',
    auth: 'user',
    params: InboxParams,
    input: DecideInboxInput,
    output: InboxDecision,
  },
  'imports.link': {
    method: 'POST',
    path: '/imports/link',
    auth: 'user',
    input: ImportLinkInput,
    output: StartJobOutput,
    idempotent: true,
  },
  // Minted on first read; naturally idempotent.
  'me.inboxAddress.get': {
    method: 'GET',
    path: '/me/inbox-address',
    auth: 'user',
    input: EmptyInput,
    output: InboxAddress,
  },
  'me.inboxAddress.regenerate': {
    method: 'POST',
    path: '/me/inbox-address/regenerate',
    auth: 'user',
    input: EmptyInput,
    output: InboxAddress,
  },
  'me.inboxAddress.revoke': {
    method: 'DELETE',
    path: '/me/inbox-address',
    auth: 'user',
    input: EmptyInput,
    output: InboxAddressStatus,
  },
  'jobs.fake': {
    method: 'POST',
    path: '/jobs/fake',
    auth: 'user',
    input: EmptyInput,
    output: StartJobOutput,
    idempotent: true,
  },
  'jobs.get': {
    method: 'GET',
    path: '/jobs/:id',
    auth: 'user',
    params: JobIdParams,
    input: EmptyInput,
    output: JobSnapshot,
  },
  'jobs.cancel': {
    method: 'POST',
    path: '/jobs/:id/cancel',
    auth: 'user',
    params: JobIdParams,
    input: EmptyInput,
    output: JobSnapshot,
  },
  'jobs.events': {
    method: 'GET',
    path: '/jobs/:id/events',
    auth: 'user',
    params: JobIdParams,
    sse: true,
    events: { [JOB_EVENT]: JobSnapshot },
  },
  'uploads.create': {
    method: 'POST',
    path: '/uploads',
    auth: 'user',
    input: CreateUploadInput,
    output: CreateUploadOutput,
    idempotent: true,
  },
  'uploads.complete': {
    method: 'POST',
    path: '/uploads/:id/complete',
    auth: 'user',
    params: AssetParams,
    input: EmptyInput,
    output: Asset,
  },
  // What her phone lifted out of a wardrobe photo it just uploaded (cutout brief): a presigned PUT
  // for the one PNG beside it, sent before the photo is read. 404 for anyone else's upload or
  // another kind. Only the iPhone app calls it; without one a piece keeps its rectangle.
  'uploads.lift': {
    method: 'POST',
    path: '/uploads/:id/lift',
    auth: 'user',
    params: AssetParams,
    input: CreateLiftInput,
    output: CreateLiftOutput,
  },
  // D20: a look photo picked in image mode and discarded before Update look. 409 while anything
  // holds it (reason `upload_in_use`); 404 for anyone else's, another kind or one already gone.
  'uploads.discard': {
    method: 'DELETE',
    path: '/uploads/:id',
    auth: 'user',
    params: AssetParams,
    input: EmptyInput,
    output: Deleted,
  },
  'assets.get': {
    method: 'GET',
    path: '/assets/:id',
    auth: 'user',
    params: AssetParams,
    input: EmptyInput,
    output: Asset,
  },
  'media.session': {
    method: 'POST',
    path: '/media/session',
    auth: 'user',
    input: EmptyInput,
    output: MediaSession,
  },
} as const satisfies Record<string, RouteDef>;

export type Routes = typeof routes;
export type RouteKey = keyof Routes;
export type JsonRouteKey = { [K in RouteKey]: Routes[K] extends SseRouteDef ? never : K }[RouteKey];
export type SseRouteKey = Exclude<RouteKey, JsonRouteKey>;
export type QueryRouteKey = {
  [K in JsonRouteKey]: Routes[K]['method'] extends 'GET' ? K : never;
}[JsonRouteKey];
export type MutationRouteKey = Exclude<JsonRouteKey, QueryRouteKey>;

// Reads the server works out from "today" in her timezone (todayIn): refetched when her device
// moves her to another zone (B6; web shell/device-timezone.tsx, native lib/timezone.tsx).
export const DATED_ROUTES = [
  'today.get',
  'today.weather',
  'plan.get',
  'plan.day',
  'notifications.list',
  'wardrobe.list',
] as const satisfies readonly QueryRouteKey[];
