import 'server-only';
import { ApiError } from '@robes/api';
import type {
  Asset,
  CreateLiftInput,
  CreateLiftOutput,
  CreateUploadInput,
  CreateUploadOutput,
  MediaSession,
  UploadKind,
} from '@robes/contracts';
import type { ConsentKind } from '@robes/core';
import { LIFT_CONTENT_TYPE } from '@robes/core/cutout';
import { QuotaExceeded, type Repositories, type UserId } from '@robes/db';
import { mediaKeys } from '@robes/media';
import type { MediaDelivery, SessionCookie } from '@robes/media/delivery';
import type { MediaStorage } from '@robes/media/storage';
import { signedRenditions } from './asset-urls';

export interface UploadDeps {
  assets: Pick<Repositories['assets'], 'createPending' | 'getForUser' | 'discardUpload'>;
  consents: Pick<Repositories['consents'], 'current'>;
  storage: Pick<MediaStorage, 'presignPut' | 'head'>;
  delivery: Pick<MediaDelivery, 'mode' | 'url' | 'sessionCookies'>;
  // Called once the original is in the bucket; dev renders in-process, AWS relies on the S3 event.
  onUploaded?(key: string): void;
}

type AssetRow = NonNullable<Awaited<ReturnType<UploadDeps['assets']['getForUser']>>>;

// The yes a photo needs before it is stored to be read by Google Gemini (App Store 5.1.2(i)): her
// close-up and full-length photo the twin's, every other photo the one asked before her first upload.
export const UPLOAD_CONSENT: Record<UploadKind, ConsentKind> = {
  wardrobe: 'ai_processing',
  wishlist: 'ai_processing',
  look_photo: 'ai_processing',
  headshot: 'photo_analysis',
  full_length: 'photo_analysis',
};

// `asks`: the client asks for the yes before an upload (the web, and phone builds from
// AI_CONSENT_APP_VERSION). An older build never asks, so it is served as before until the minimum
// app version passes it.
export async function createUpload(
  deps: UploadDeps,
  userId: UserId,
  input: CreateUploadInput,
  asks = true,
): Promise<CreateUploadOutput> {
  const consent = UPLOAD_CONSENT[input.kind];
  if (asks && (await deps.consents.current(userId))[consent] !== true) {
    throw new ApiError('forbidden', { details: { reason: 'consent_required', consent } });
  }
  let asset: { id: string };
  try {
    asset = await deps.assets.createPending(userId, input, {
      quota: { metric: 'upload.image', cost: 1 },
    });
  } catch (err) {
    if (!(err instanceof QuotaExceeded)) throw err;
    const retryAfterSeconds = Math.max(1, Math.ceil((err.resetAt.getTime() - Date.now()) / 1000));
    throw new ApiError('quota_exceeded', { retryAfterSeconds });
  }
  const upload = await deps.storage.presignPut(mediaKeys.original(userId, asset.id), {
    contentType: input.contentType,
    bytes: input.bytes,
  });
  return { assetId: asset.id, upload: { ...upload, expiresAt: upload.expiresAt.toISOString() } };
}

async function loadOwned(deps: UploadDeps, userId: UserId, assetId: string): Promise<AssetRow> {
  const row = await deps.assets.getForUser(userId, assetId);
  if (!row || row.status === 'deleted') throw new ApiError('not_found');
  return row;
}

async function toAsset(deps: UploadDeps, userId: UserId, row: AssetRow): Promise<Asset> {
  const { master, renditions } = await signedRenditions(deps.delivery, userId, row);
  return {
    id: row.id,
    kind: row.kind,
    status: row.status as Asset['status'],
    width: row.width,
    height: row.height,
    blurhash: row.blurhash,
    master,
    renditions,
  };
}

export async function getAsset(deps: UploadDeps, userId: UserId, assetId: string): Promise<Asset> {
  return toAsset(deps, userId, await loadOwned(deps, userId, assetId));
}

// What her phone lifted out of a wardrobe photo of hers (cutout brief): one PNG of exactly the
// size she named, beside the original, where the renderer finds it when the photo's pieces are
// cut. It is derived from the photo and never shown; it goes when uploads/ expires.
export async function createLiftUpload(
  deps: UploadDeps,
  userId: UserId,
  assetId: string,
  input: CreateLiftInput,
): Promise<CreateLiftOutput> {
  const row = await loadOwned(deps, userId, assetId);
  if (row.kind !== 'wardrobe') throw new ApiError('not_found');
  const upload = await deps.storage.presignPut(mediaKeys.lift(userId, row.id), {
    contentType: LIFT_CONTENT_TYPE,
    bytes: input.bytes,
  });
  return { upload: { ...upload, expiresAt: upload.expiresAt.toISOString() } };
}

// Client calls this after its PUT succeeds; idempotent once the asset has left `pending`.
export async function completeUpload(
  deps: UploadDeps,
  userId: UserId,
  assetId: string,
): Promise<Asset> {
  const row = await loadOwned(deps, userId, assetId);
  if (row.status === 'pending') {
    const key = mediaKeys.original(userId, row.id);
    if (!(await deps.storage.head(key))) throw new ApiError('conflict');
    deps.onUploaded?.(key);
  }
  return toAsset(deps, userId, row);
}

// D20: a look photo she picked in image mode, then discarded before Update look accepted it. It
// leaves every read now; the maintenance worker (the only role that may delete media) removes its
// files and row within the hour. One on a look stays (409 upload_in_use).
export async function discardUpload(
  deps: UploadDeps,
  userId: UserId,
  assetId: string,
): Promise<{ ok: true }> {
  const outcome = await deps.assets.discardUpload(userId, assetId);
  if (outcome === 'not_found') throw new ApiError('not_found');
  if (outcome === 'held') throw new ApiError('conflict', { details: { reason: 'upload_in_use' } });
  return { ok: true };
}

export function startMediaSession(
  deps: UploadDeps,
  userId: UserId,
  setCookie: (cookie: SessionCookie) => void,
): MediaSession {
  const cookies = deps.delivery.sessionCookies(userId);
  if (deps.delivery.mode === 'local' || cookies.length === 0) return { mode: 'local' };
  for (const cookie of cookies) setCookie(cookie);
  const expiresAt = Math.min(...cookies.map((c) => c.expires.getTime()));
  return { mode: 'cookies', expiresAt: new Date(expiresAt).toISOString() };
}
