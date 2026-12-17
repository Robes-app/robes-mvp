import { AiError, createFakeProvider } from '@robes/ai';
import { verifiedUserId } from '@robes/db';
import { describe, expect, it, vi } from 'vitest';
import { JobError } from '../runtime';
import { createLookRenderHandler, STYLIST_FRAME_FEATURE } from './look-render';

// A look Robes' stylist builds for her, drawn on her before it is sent (plan 2026-12-10, PR 3).
const USER = verifiedUserId('11111111-1111-4111-8111-111111111111');
const LOOK = '77777777-7777-4777-8777-777777777777';
const PIECE = '22222222-2222-4222-8222-222222222222';
const PHOTO = '33333333-3333-4333-8333-333333333333';
const ASSET = '44444444-4444-4444-8444-444444444444';
const TWIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const JOB = '66666666-6666-4666-8666-666666666666';

const avatarRow = (over: Record<string, unknown> = {}) => ({
  genderIdentity: 'woman',
  modelPreset: null,
  filedCellId: null,
  twinAssetId: null,
  twinKey: null,
  avatarPrefs: {},
  heightCm: null,
  sizeUk: null,
  bustBand: null,
  bustCup: null,
  bustCm: null,
  waistCm: null,
  ageBand: null,
  bodyType: null,
  headshotAssetId: null,
  skinHex: null,
  hairHex: null,
  ...over,
});

function setup(
  o: {
    found?: Record<string, unknown> | null;
    avatar?: Record<string, unknown>;
    landed?: boolean;
    ai?: ReturnType<typeof createFakeProvider>;
  } = {},
) {
  const ai = o.ai ?? createFakeProvider();
  const generateImage = vi.spyOn(ai, 'generateImage');
  const stylist = {
    look: vi.fn(async () =>
      o.found === null
        ? undefined
        : {
            look: {
              id: LOOK,
              name: 'Camel, sharpened',
              note: 'Monday at the office.',
              position: 1,
              proposals: [
                { key: 'p-loafers1', name: 'Tan loafers', category: 'Shoes', brand: 'Gucci' },
              ],
              renderKey: 'frame:k1',
            },
            pieces: [
              {
                id: PIECE,
                label: 'Camel coat',
                category: 'Outerwear',
                color: 'camel',
                brand: 'Max Mara',
                imageAssetId: PHOTO,
                pictureUrl: null,
                assetStatus: 'ready',
                shape: null,
                detail: null,
                categoryL2: null,
                categoryL3: null,
                length: null,
                createdAt: new Date('2026-12-01T00:00:00Z'),
                role: 'anchor',
              },
            ],
            styling: {},
            aiProcessing: true,
            ...o.found,
          },
    ),
    setFrame: vi.fn(async () => o.landed ?? true),
    failFrame: vi.fn(async () => {}),
  };
  const styling = {
    context: vi.fn(async () => ({ gender: 'woman', styleIcons: ['Phoebe Philo'] })),
    modelCellId: vi.fn(async () => null),
    createGeneratedAsset: vi.fn(async () => ASSET),
    discardGenerated: vi.fn(async () => {}),
  };
  const cell = vi.fn(async (key: string) => ({
    id: key,
    status: 'ready',
    bucketKey: `catalog/avatar/${key}.png`,
    contentType: 'image/png',
  }));
  const model = {
    cell,
    model: vi.fn(async () => avatarRow(o.avatar)),
    readyAssets: vi.fn(async () => new Map()),
  };
  const storage = {
    getObject: vi.fn(async () => new Uint8Array([1])),
    putObject: vi.fn(async () => {}),
  };
  const ledger = { record: vi.fn(async (_call: object) => {}) };
  const writeStage = vi.fn(async () => {});
  const handler = createLookRenderHandler({
    ai,
    storage,
    styling: styling as never,
    frames: {} as never,
    model: model as never,
    stylist: stylist as never,
    ledger,
  });
  const run = (frameKey = 'k1') =>
    handler.run({
      jobId: JOB,
      userId: USER,
      input: { target: 'stylist', stylistLookId: LOOK, frameKey },
      signal: new AbortController().signal,
      writeStage,
      isCancelled: async () => false,
    });
  return { run, generateImage, stylist, styling, ledger, cell, writeStage };
}

describe('look_render: a stylist’s look', () => {
  it('draws her rack on a Robes model in its scene, on Robes’ own ledger line', async () => {
    const { run, generateImage, stylist, ledger, cell, writeStage } = setup();
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(stylist.look).toHaveBeenCalledWith(USER, LOOK);
    // No model chosen: the look's place in the set picks the Robes model, as a set's ways do.
    expect(cell).toHaveBeenCalledWith(expect.stringMatching(/^w-r2/));
    const call = generateImage.mock.calls[0]?.[0];
    expect(call?.feature).toBe(STYLIST_FRAME_FEATURE);
    expect(call?.prompt).toContain('Camel coat');
    expect(call?.prompt).toContain('Tan loafers');
    expect(call?.prompt).toContain('The scene: ');
    // Her coat's photo rides beside the model.
    expect(call?.references).toHaveLength(2);
    expect(ledger.record).toHaveBeenCalledWith(
      expect.objectContaining({ feature: STYLIST_FRAME_FEATURE, userId: USER, jobId: JOB }),
    );
    expect(stylist.setFrame).toHaveBeenCalledWith(USER, LOOK, 'k1', ASSET, 'robes', 'w-r2');
    expect(writeStage).toHaveBeenCalledWith('images', {
      images: [{ idx: 0, status: 'ready', assetId: ASSET }],
    });
  });

  it('draws each piece as Liberty said it is worn (15 Dec 2026)', async () => {
    const { run, generateImage } = setup({
      found: { styling: { [PIECE]: 'thrown over the shoulders', 'p-loafers1': 'no socks' } },
    });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    const prompt = generateImage.mock.calls[0]?.[0]?.prompt;
    expect(prompt).toContain('thrown over the shoulders');
    expect(prompt).toContain('no socks');
  });

  it('draws on her twin when she has one, recorded as her twin', async () => {
    const { run, stylist, cell } = setup({
      avatar: { twinAssetId: TWIN, twinKey: 'k', sizeUk: 12 },
    });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(cell).not.toHaveBeenCalled();
    expect(stylist.setFrame).toHaveBeenCalledWith(USER, LOOK, 'k1', ASSET, 'twin', null);
  });

  it('draws nothing without her yes to Gemini reading her photos', async () => {
    const { run, generateImage, stylist } = setup({ found: { aiProcessing: false } });
    await expect(run()).rejects.toEqual(new JobError('no_consent'));
    expect(generateImage).not.toHaveBeenCalled();
    expect(stylist.failFrame).toHaveBeenCalledWith(USER, LOOK, 'k1');
  });

  it('draws nothing for a rack that has moved on, or a look that has gone', async () => {
    const moved = setup();
    await expect(moved.run('k0')).rejects.toEqual(new JobError('superseded'));
    expect(moved.generateImage).not.toHaveBeenCalled();
    expect(moved.stylist.failFrame).not.toHaveBeenCalled();
    const gone = setup({ found: null });
    await expect(gone.run()).rejects.toEqual(new JobError('not_found'));
  });

  it('gives the picture back when it can no longer land', async () => {
    const { run, styling } = setup({ landed: false });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(styling.discardGenerated).toHaveBeenCalledWith(USER, ASSET);
  });

  it('marks the drawing failed when the image model fails, and answers with a code alone', async () => {
    const ai = createFakeProvider();
    vi.spyOn(ai, 'generateImage').mockRejectedValue(new AiError('timeout'));
    const { run, stylist } = setup({ ai });
    await expect(run()).rejects.toEqual(new JobError('ai_timeout'));
    expect(stylist.failFrame).toHaveBeenCalledWith(USER, LOOK, 'k1');
  });

  it('has nothing to draw on an empty rack', async () => {
    const { run, generateImage } = setup({
      found: {
        pieces: [],
        look: { renderKey: 'frame:k1', proposals: [], name: '', note: null, position: 0, id: LOOK },
      },
    });
    await expect(run()).rejects.toEqual(new JobError('empty_look'));
    expect(generateImage).not.toHaveBeenCalled();
  });
});
