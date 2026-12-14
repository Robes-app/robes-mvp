import type { QuarterTurn } from '@robes/core/wardrobe';
import { mediaKeys } from './keys';
import type { MediaStorage } from './storage';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Rotate on the piece page: which piece's photograph this upload turns, from which asset, and by
// how much (clockwise). The piece takes the turned photograph only once it is ready, and only
// while it still shows the one turned (`adoptTurned`).
export interface TurnRequest {
  pieceId: string;
  from: string;
  degrees: QuarterTurn;
  // The cutout pair was sent beside the photo.
  cutout: boolean;
}

export function encodeTurnRequest(turn: TurnRequest): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(turn));
}

// The request a turn's S3 event names, or null: gone, or not one we wrote.
export async function readTurnRequest(
  storage: Pick<MediaStorage, 'getObject'>,
  userId: string,
  assetId: string,
): Promise<TurnRequest | null> {
  const bytes = await storage.getObject(mediaKeys.turn(userId, assetId));
  if (!bytes) return null;
  try {
    const { pieceId, from, degrees, cutout } = JSON.parse(
      new TextDecoder().decode(bytes),
    ) as Record<string, unknown>;
    if (typeof pieceId !== 'string' || !UUID.test(pieceId)) return null;
    if (typeof from !== 'string' || !UUID.test(from)) return null;
    if (degrees !== 90 && degrees !== 180 && degrees !== 270) return null;
    return { pieceId, from, degrees, cutout: cutout === true };
  } catch {
    return null;
  }
}
