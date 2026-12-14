import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { mediaKeys } from './keys';
import { rotateAsset } from './rotate';

const USER = '11111111-1111-4111-8111-111111111111';
const FROM = '22222222-2222-4222-8222-222222222222';
const TO = '33333333-3333-4333-8333-333333333333';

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

function store(initial: Record<string, Uint8Array>) {
  const objects = new Map(Object.entries(initial));
  return {
    objects,
    storage: {
      getObject: async (key: string) => objects.get(key) ?? null,
      putObject: async (key: string, body: Uint8Array) => {
        objects.set(key, body);
      },
    },
  };
}

async function pixel(bytes: Uint8Array, x: number, y: number): Promise<number[]> {
  const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  const at = (y * info.width + x) * info.channels;
  return [data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0];
}

describe('rotateAsset', () => {
  it('turns the master clockwise into a new asset, with every rendition', async () => {
    const { objects, storage } = store({
      [mediaKeys.master(USER, FROM)]: await halves(2048, 1536),
    });
    const out = await rotateAsset(
      { storage },
      USER,
      { id: FROM, hasCutout: false, catalogBase: null },
      TO,
      90,
    );
    expect(out).toMatchObject({ width: 1536, height: 2048, hasCutout: false });
    expect(out?.bucketKey).toBe(mediaKeys.master(USER, TO));
    const master = objects.get(mediaKeys.master(USER, TO));
    if (!master) throw new Error('no master');
    // Clockwise: the red left half is now the top.
    const [r, , b] = await pixel(master, 768, 100);
    expect(r).toBeGreaterThan(200);
    expect(b).toBeLessThan(60);
    for (const width of out?.renditions.widths ?? []) {
      expect(objects.has(mediaKeys.rendition(USER, TO, width, 'avif'))).toBe(true);
      expect(objects.has(mediaKeys.rendition(USER, TO, width, 'webp'))).toBe(true);
    }
    // The old photograph's files are left as they were.
    expect([...objects.keys()].filter((k) => k.includes(FROM))).toHaveLength(1);
  });

  it('turns the cutout and its white-ground twin with the photograph', async () => {
    const cutout = await sharp({
      create: { width: 400, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .webp()
      .toBuffer();
    const { objects, storage } = store({
      [mediaKeys.master(USER, FROM)]: await halves(400, 200),
      [mediaKeys.cutout(USER, FROM)]: cutout,
      [mediaKeys.cutoutReference(USER, FROM)]: await halves(400, 200),
    });
    const out = await rotateAsset(
      { storage },
      USER,
      { id: FROM, hasCutout: true, catalogBase: null },
      TO,
      270,
    );
    expect(out?.hasCutout).toBe(true);
    const turned = await sharp(objects.get(mediaKeys.cutout(USER, TO))).metadata();
    expect([turned.width, turned.height, turned.hasAlpha]).toEqual([200, 400, true]);
    const reference = objects.get(mediaKeys.cutoutReference(USER, TO));
    if (!reference) throw new Error('no reference');
    // Anticlockwise: the red left half is now the bottom.
    const [r] = await pixel(reference, 100, 390);
    expect(r).toBeGreaterThan(200);
  });

  it('leaves the cutout off when either of its files is gone', async () => {
    const { storage } = store({
      [mediaKeys.master(USER, FROM)]: await halves(400, 200),
      [mediaKeys.cutout(USER, FROM)]: await halves(400, 200),
    });
    const out = await rotateAsset(
      { storage },
      USER,
      { id: FROM, hasCutout: true, catalogBase: null },
      TO,
      90,
    );
    expect(out?.hasCutout).toBe(false);
  });

  it('answers null when the master is gone', async () => {
    const { storage } = store({});
    expect(
      await rotateAsset(
        { storage },
        USER,
        { id: FROM, hasCutout: false, catalogBase: null },
        TO,
        90,
      ),
    ).toBeNull();
  });
});
