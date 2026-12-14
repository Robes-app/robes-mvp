import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { mediaKeys } from './keys';
import { type AssetStore, processUpload } from './process';
import { encodeTurnRequest } from './turn-request';

const USER = '11111111-1111-4111-8111-111111111111';
const PIECE = '22222222-2222-4222-8222-222222222222';
const FROM = '33333333-3333-4333-8333-333333333333';
const TO = '44444444-4444-4444-8444-444444444444';

// A photo wider than tall, red on its left half, so a turn shows where the red went.
async function halves(width: number, height: number): Promise<Buffer> {
  const red = await sharp({
    create: { width: width / 2, height, channels: 3, background: '#ff0000' },
  })
    .png()
    .toBuffer();
  return sharp({ create: { width, height, channels: 3, background: '#0000ff' } })
    .composite([{ input: red, left: 0, top: 0 }])
    .jpeg()
    .toBuffer();
}

async function pixel(bytes: Uint8Array, x: number, y: number): Promise<number[]> {
  const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  const at = (y * info.width + x) * info.channels;
  return [data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0];
}

// RenditionFn's side of rotate: the API put the photograph the old way up as the new asset's
// original, with the request and the cutout pair beside it.
function harness(objects: Record<string, Uint8Array>) {
  const store = new Map(Object.entries(objects));
  const ready = new Map<string, Parameters<AssetStore['markReady']>[1]>();
  const adoptTurned = vi.fn(async () => true);
  const assets: AssetStore = {
    get: async (id) => (id === TO ? { userId: USER, status: 'pending' } : undefined),
    markReady: async (id, meta) => {
      ready.set(id, meta);
      return true;
    },
    markFailed: async () => {},
    markCutout: async () => true,
    adoptTurned,
  };
  const storage = {
    getObject: async (key: string) => store.get(key) ?? null,
    putObject: async (key: string, body: Uint8Array) => {
      store.set(key, body);
    },
    deleteObject: async (key: string) => {
      store.delete(key);
    },
    deletePrefix: async () => 0,
  };
  return { deps: { storage, assets }, store, ready, adoptTurned };
}

const request = (degrees: 90 | 180 | 270) =>
  encodeTurnRequest({ pieceId: PIECE, from: FROM, degrees });

describe('processUpload with a turn request', () => {
  it('renders the photograph turned clockwise, then gives it to the piece', async () => {
    const h = harness({
      [mediaKeys.original(USER, TO)]: await halves(2048, 1536),
      [mediaKeys.turn(USER, TO)]: request(90),
    });
    const result = await processUpload(h.deps, mediaKeys.original(USER, TO));
    expect(result).toMatchObject({ status: 'ready', assetId: TO });
    expect(h.ready.get(TO)).toMatchObject({ width: 1536, height: 2048 });
    expect(h.ready.get(TO)?.hasCutout).toBeUndefined();
    const master = h.store.get(mediaKeys.master(USER, TO));
    if (!master) throw new Error('no master');
    // Clockwise: the red left half is now the top.
    const [r, , b] = await pixel(master, 768, 100);
    expect(r).toBeGreaterThan(200);
    expect(b).toBeLessThan(60);
    expect(h.adoptTurned).toHaveBeenCalledWith(USER, PIECE, FROM, TO);
  });

  it('turns the cutout and its white-ground twin with the photograph', async () => {
    const cutout = await sharp({
      create: { width: 400, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .webp()
      .toBuffer();
    const h = harness({
      [mediaKeys.original(USER, TO)]: await halves(400, 200),
      [mediaKeys.turn(USER, TO)]: request(270),
      [mediaKeys.turnCutout(USER, TO)]: cutout,
      [mediaKeys.turnCutoutReference(USER, TO)]: await halves(400, 200),
    });
    await processUpload(h.deps, mediaKeys.original(USER, TO));
    expect(h.ready.get(TO)?.hasCutout).toBe(true);
    const turned = await sharp(h.store.get(mediaKeys.cutout(USER, TO))).metadata();
    expect([turned.width, turned.height, turned.hasAlpha]).toEqual([200, 400, true]);
    const reference = h.store.get(mediaKeys.cutoutReference(USER, TO));
    if (!reference) throw new Error('no reference');
    // Anticlockwise: the red left half is now the bottom.
    const [r] = await pixel(reference, 100, 390);
    expect(r).toBeGreaterThan(200);
  });

  it('leaves the cutout off when half its pair is missing', async () => {
    const h = harness({
      [mediaKeys.original(USER, TO)]: await halves(400, 200),
      [mediaKeys.turn(USER, TO)]: request(90),
      [mediaKeys.turnCutout(USER, TO)]: await halves(400, 200),
    });
    await processUpload(h.deps, mediaKeys.original(USER, TO));
    expect(h.ready.get(TO)?.hasCutout).toBeUndefined();
    expect(h.adoptTurned).toHaveBeenCalled();
  });

  it('reads a request it did not write as no request: the photo renders as it came', async () => {
    const h = harness({
      [mediaKeys.original(USER, TO)]: await halves(400, 200),
      [mediaKeys.turn(USER, TO)]: new TextEncoder().encode(
        JSON.stringify({ pieceId: 'x', from: FROM, degrees: 45 }),
      ),
    });
    await processUpload(h.deps, mediaKeys.original(USER, TO));
    expect(h.ready.get(TO)).toMatchObject({ width: 400, height: 200 });
    expect(h.adoptTurned).not.toHaveBeenCalled();
  });
});
