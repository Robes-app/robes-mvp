// Rotate on the piece page (design "Manual rotate", Dec 2026): her photograph spins a quarter
// clockwise the moment she taps, and the server catches up behind it. One turn is in flight at a
// time; taps made meanwhile wait and go together once it lands, so three quick taps are one
// three-quarter turn rather than three races. Web and native read the same state through
// usePiecePhoto (app/src/components/wardrobe/use-piece-photo.ts, mobile/src/features/wardrobe/pieces.ts).

export type QuarterTurn = 90 | 180 | 270;

// How long a tap's spin takes. A turn that lands sooner waits for it, so the turned photograph
// never cuts a spin short.
export const TURN_SPIN_MS = 300;

// Resolves once the spin started at `spunAt` (ms) has finished.
export function spinDone(spunAt: number, now: number = Date.now()): Promise<void> {
  const left = spunAt + TURN_SPIN_MS - now;
  return left > 0 ? new Promise((resolve) => setTimeout(resolve, left)) : Promise.resolve();
}

export interface TurnState {
  // Quarter turns the server is turning now, and those tapped since.
  sent: number;
  queued: number;
  // Whether the photograph moves to the new angle or is simply there: a tap or a failure
  // spins it; a turn landing swaps in the turned photograph at the same angle, so nothing moves.
  animate: boolean;
}

export const TURN_IDLE: TurnState = { sent: 0, queued: 0, animate: false };

// `dropped`: she replaced the photograph mid-turn, so the turn is let go of with no word and no
// spin back: her new photograph stands as it is.
export type TurnEvent = 'tap' | 'landed' | 'failed' | 'dropped';

const asTurn = (quarters: number): QuarterTurn | null =>
  quarters % 4 === 0 ? null : (((quarters % 4) * 90) as QuarterTurn);

// The next state, and the turn to send now (null: nothing to send).
export function turnNext(
  state: TurnState,
  event: TurnEvent,
): { state: TurnState; send: QuarterTurn | null } {
  if (event === 'tap') {
    if (state.sent === 0) return { state: { sent: 1, queued: 0, animate: true }, send: 90 };
    return { state: { ...state, queued: state.queued + 1, animate: true }, send: null };
  }
  if (event === 'failed') return { state: { sent: 0, queued: 0, animate: true }, send: null };
  if (event === 'dropped') return { state: TURN_IDLE, send: null };
  // Landed: the photograph now holds the turn that was sent. What she tapped since goes next,
  // a full turn of taps being no turn at all.
  const send = asTurn(state.queued);
  return { state: { sent: send ? send / 90 : 0, queued: 0, animate: false }, send };
}

// How far the photograph on screen is turned beyond the one stored, in degrees clockwise.
export function turnDegrees(state: TurnState): number {
  return (state.sent + state.queued) * 90;
}

// The scale that keeps a contained photograph whole in its frame while it stands turned a
// quarter: exactly the size the turned photograph will have once it lands, so the swap does not
// jump. Without the photograph's own size, the scale that fits any photograph.
export function turnScale(
  degrees: number,
  frame: { width: number; height: number },
  image: { width: number; height: number } | null,
): number {
  if (degrees % 180 === 0 || frame.width <= 0 || frame.height <= 0) return 1;
  if (!image || image.width <= 0 || image.height <= 0) {
    return Math.min(frame.width / frame.height, frame.height / frame.width);
  }
  const fit = Math.min(frame.width / image.width, frame.height / image.height);
  const shownWidth = image.width * fit;
  const shownHeight = image.height * fit;
  return Math.min(frame.width / shownHeight, frame.height / shownWidth);
}

// How often, and for how long, a turn on its way is looked for: RenditionFn turns and renders
// it in a few seconds, slower from cold.
export const TURN_POLL_MS = 800;
export const TURN_WAIT_MS = 45_000;

interface Shown {
  image: { assetId: string; status: string; renditions: readonly unknown[] } | null;
}

// Reads the piece until it shows the turned photograph (`assetId`), ready to be drawn: the piece
// then; 'moved' once it shows neither that nor the photo turned (`from`: she replaced it, and the
// turn is let go of); or null when it never lands in time (the turn failed).
export async function turnLanded<P extends Shown>(
  read: () => Promise<P>,
  assetId: string,
  from: string | null,
  opts: { every?: number; within?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<P | 'moved' | null> {
  const every = opts.every ?? TURN_POLL_MS;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const tries = Math.ceil((opts.within ?? TURN_WAIT_MS) / every);
  for (let i = 0; i < tries; i++) {
    await sleep(every);
    const piece = await read().catch(() => null);
    if (!piece) continue;
    const image = piece.image;
    if (image?.assetId === assetId && image.status === 'ready' && image.renditions.length > 0) {
      return piece;
    }
    if (from && image?.assetId !== assetId && image?.assetId !== from) return 'moved';
  }
  return null;
}

// The turn to draw over the photograph shown. Should the piece reach the page with the turned
// photograph before the turn has landed (a refetch got there first), the quarters already in it
// are not drawn twice.
export function turnShown(
  state: TurnState,
  shownAssetId: string | null | undefined,
  awaiting: string | null,
): { degrees: number; animate: boolean } {
  const degrees = turnDegrees(state);
  if (awaiting && shownAssetId === awaiting) {
    return { degrees: degrees - state.sent * 90, animate: false };
  }
  return { degrees, animate: state.animate };
}
