import { AiError, createFakeProvider } from '@robes/ai';
import {
  closetCategoriesIn,
  fakeDetailOutput,
  fakeFindOutput,
} from '@robes/ai/prompts/wardrobe-pieces';
import { verifiedUserId } from '@robes/db';
import { describe, expect, it, vi } from 'vitest';
import { JobError } from '../runtime';
import { createWardrobePiecesHandler } from './wardrobe-pieces';

const USER = verifiedUserId('11111111-1111-4111-8111-111111111111');
const ASSET = '33333333-3333-4333-8333-333333333333';
const SHOES = '55555555-5555-4555-8555-555555555555';
const JOB = '44444444-4444-4444-8444-444444444444';

function setup(
  opts: {
    status?: string[];
    master?: boolean | 'forbidden';
    closet?: boolean;
    // The first step's answer, over the fixture's.
    output?: object;
    aiError?: AiError;
    // A piece whose detail read fails, by its name.
    detailFails?: string;
  } = {},
) {
  const statuses = [...(opts.status ?? ['ready'])];
  let crops = 0;
  const reads = {
    source: vi.fn(async () => ({
      id: ASSET,
      kind: 'wardrobe',
      status: (statuses.length > 1 ? statuses.shift() : statuses[0]) ?? 'ready',
    })),
    closet: vi.fn(async () =>
      opts.closet
        ? [
            {
              id: '66666666-6666-4666-8666-666666666666',
              label: 'Cream silk shirt',
              category: 'Tops',
              color: 'Cream',
              brand: 'Studio',
            },
            {
              id: SHOES,
              label: 'White running shoes',
              category: 'Shoes',
              color: 'White',
              brand: null,
            },
          ]
        : [],
    ),
    createCrop: vi.fn(async (..._args: unknown[]) => {
      crops += 1;
      return `7777777${crops}-7777-4777-8777-777777777777`;
    }),
  };
  const ledger = { record: vi.fn(async () => {}) };
  const storage = {
    getObject: vi.fn(async () => new Uint8Array([1, 2, 3])),
    copyObject: vi.fn(async () => {}),
    // The master lands before the renditions; by default it isn't there until `ready`.
    head: vi.fn(async (_key: string) => {
      // The worker has no s3:ListBucket, so S3 answers a missing key with 403, not 404.
      if (opts.master === 'forbidden')
        throw Object.assign(new Error('Forbidden'), { $metadata: { httpStatusCode: 403 } });
      return opts.master ? { bytes: 3, contentType: 'image/jpeg' } : null;
    }),
  };
  const onGenerated = vi.fn(async () => {});
  const ai = opts.aiError
    ? {
        name: 'fake' as const,
        generateJson: vi.fn(async () => {
          throw opts.aiError;
        }),
        generateImage: vi.fn(),
      }
    : createFakeProvider({
        'wardrobe.pieces.find': (req) => ({
          ...fakeFindOutput(closetCategoriesIn(req.user)),
          ...opts.output,
        }),
        'wardrobe.pieces.detail': (req) =>
          opts.detailFails && req.user.includes(`"${opts.detailFails}"`)
            ? { not: 'valid' }
            : { ...fakeDetailOutput(req.user), ai_generated_notes: 'Read on its own.' },
      });
  const handler = createWardrobePiecesHandler({
    ai: ai as never,
    storage,
    reads: reads as never,
    ledger,
    onGenerated,
    assetWaitMs: 50,
    pollMs: 5,
  });
  const writeStage = vi.fn(async (_stage: string, _out: Record<string, unknown>) => {});
  const run = (input: Record<string, unknown> = { assetId: ASSET }) =>
    handler.run({
      jobId: JOB,
      userId: USER,
      input,
      signal: new AbortController().signal,
      writeStage,
      isCancelled: async () => false,
    });
  return { run, reads, ledger, storage, writeStage, onGenerated };
}

describe('wardrobe_pieces handler', () => {
  it('reads every piece, cuts a crop of each and writes the read on the job', async () => {
    const { run, reads, storage, writeStage, onGenerated, ledger } = setup({ closet: true });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(storage.getObject).toHaveBeenCalledWith(`media/${USER}/${ASSET}/master.jpg`);
    expect(reads.createCrop).toHaveBeenCalledTimes(3);
    expect(reads.createCrop).toHaveBeenCalledWith(USER, ASSET, {
      x: 0.35,
      y: 0.85,
      w: 0.3,
      h: 0.12,
    });
    expect(storage.copyObject).toHaveBeenCalledWith(
      `media/${USER}/${ASSET}/master.jpg`,
      `uploads/${USER}/77777771-7777-4777-8777-777777777777/original`,
    );
    expect(onGenerated).toHaveBeenCalledTimes(3);
    // Two steps (wardrobe-pieces v5): the pieces, then each one's fields, each on the ledger.
    expect(ledger.record).toHaveBeenCalledWith(
      expect.objectContaining({ feature: 'wardrobe.pieces.find', status: 'ok' }),
    );
    const features = (ledger.record.mock.calls as unknown as Array<[{ feature: string }]>).map(
      ([line]) => line.feature,
    );
    expect(features.filter((f) => f === 'wardrobe.pieces.detail')).toHaveLength(3);
    // The names first, as soon as the pieces are found (Edit look redesign 02), then the read.
    expect(writeStage.mock.calls[0]?.[1]).toEqual({
      assetId: ASSET,
      foundPieces: [
        { label: 'Cream long-sleeve t-shirt', category: 'Tops' },
        { label: 'Black leggings', category: 'Bottoms' },
        { label: 'White running shoes', category: 'Shoes' },
      ],
    });
    const out = writeStage.mock.calls.at(-1)?.[1] as {
      assetId: string;
      readPieces: Array<{ label: string; match: unknown; cropAssetId: string; itemDna: object }>;
    };
    expect(out.assetId).toBe(ASSET);
    expect(out.readPieces.map((p) => p.label)).toEqual([
      'Cream long-sleeve t-shirt',
      'Black leggings',
      'White running shoes',
    ]);
    expect(out.readPieces[2]?.match).toEqual({ pieceId: SHOES, confidence: 0.8 });
    expect(out.readPieces[0]?.match).toBeNull();
    expect(out.readPieces[0]?.itemDna).toBeDefined();
    // Each piece's fields come from its own read.
    expect((out.readPieces[0] as { notes?: string }).notes).toBe('Read on its own.');
  });

  it('keeps a piece whose own read fails, with what the first step found', async () => {
    const { run, writeStage } = setup({ detailFails: 'Black leggings' });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    const out = writeStage.mock.calls.at(-1)?.[1] as {
      readPieces: Array<{ label: string; category: string; notes: string | null }>;
    };
    expect(out.readPieces.map((p) => p.label)).toEqual([
      'Cream long-sleeve t-shirt',
      'Black leggings',
      'White running shoes',
    ]);
    expect(out.readPieces[1]).toMatchObject({ category: 'Bottoms' });
    expect(out.readPieces[1]?.notes ?? '').toBe('');
  });

  it('asks for a cutout of every piece not worn, when her phone sent what it lifted', async () => {
    const out = fakeFindOutput();
    const [, leggings] = out.pieces;
    if (!leggings) throw new Error('fixture');
    leggings.worn = true;
    const { run, reads } = setup({ output: out });
    await expect(run({ assetId: ASSET, lifted: true })).resolves.toEqual({ status: 'succeeded' });
    const tee = { x: 0.3, y: 0.15, w: 0.4, h: 0.25 };
    const shoes = { x: 0.35, y: 0.85, w: 0.3, h: 0.12 };
    const plan = { route: 'on-device', boxes: [tee, shoes], jobId: JOB };
    expect(reads.createCrop.mock.calls).toEqual([
      [USER, ASSET, tee, { ...plan, index: 0 }],
      // Worn: its rectangle, and no part in the others' cutouts.
      [USER, ASSET, { x: 0.35, y: 0.42, w: 0.3, h: 0.38 }],
      [USER, ASSET, shoes, { ...plan, index: 1 }],
    ]);
  });

  it('asks for none without a lift: the web, an older phone', async () => {
    const { run, reads } = setup();
    await run();
    for (const call of reads.createCrop.mock.calls) expect(call).toHaveLength(3);
  });

  it('waits for the photo’s renditions, then fails cleanly on an unreadable one', async () => {
    const waited = setup({ status: ['pending', 'ready'] });
    await expect(waited.run()).resolves.toEqual({ status: 'succeeded' });
    expect(waited.reads.source).toHaveBeenCalledTimes(2);
    await expect(setup({ status: ['failed'] }).run()).rejects.toEqual(
      new JobError('unreadable_photo'),
    );
    await expect(setup().run({ assetId: 'nope' })).rejects.toEqual(new JobError('invalid_input'));
  });

  it('reads as soon as the master is stored, without waiting for the renditions', async () => {
    const early = setup({ status: ['pending'], master: true });
    await expect(early.run()).resolves.toEqual({ status: 'succeeded' });
    expect(early.reads.source).toHaveBeenCalledTimes(1);
    expect(early.storage.head).toHaveBeenCalledWith(`media/${USER}/${ASSET}/master.jpg`);
    await expect(setup({ status: ['failed'], master: true }).run()).rejects.toEqual(
      new JobError('unreadable_photo'),
    );
  });

  // Staging, 7 Nov: every read failed while the photo rendered, on the 403 for a missing master.
  it('waits for `ready` when the master check is refused, and never fails on it', async () => {
    const refused = setup({ status: ['pending', 'pending', 'ready'], master: 'forbidden' });
    await expect(refused.run()).resolves.toEqual({ status: 'succeeded' });
    expect(refused.reads.source).toHaveBeenCalledTimes(3);
    await expect(setup({ status: ['pending'], master: 'forbidden' }).run()).rejects.toEqual(
      new JobError('asset_not_ready'),
    );
  });

  it('keeps the photo and cuts nothing when no piece is seen', async () => {
    const { run, reads, writeStage } = setup({ output: { no_item_detected: true, pieces: [] } });
    await expect(run()).resolves.toEqual({ status: 'partial' });
    expect(reads.createCrop).not.toHaveBeenCalled();
    expect(writeStage).toHaveBeenCalledWith('text', {
      assetId: ASSET,
      noItemDetected: true,
      readPieces: [],
    });
  });

  it('turns a model failure into a short code and records its usage', async () => {
    const usage = {
      model: 'm',
      family: 'f',
      tokensIn: 1,
      tokensOut: 0,
      images: 0,
      costMicros: 1,
      latencyMs: 1,
    };
    const { run, ledger } = setup({ aiError: new AiError('invalid_output', usage) });
    await expect(run()).rejects.toEqual(new JobError('ai_invalid_output'));
    expect(ledger.record).toHaveBeenCalledWith(expect.objectContaining({ status: 'error' }));
  });
});
