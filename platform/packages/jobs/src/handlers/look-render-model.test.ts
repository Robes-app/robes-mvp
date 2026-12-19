import { createFakeProvider } from '@robes/ai';
import { wornLine } from '@robes/ai/prompts/avatar';
import { verifiedUserId } from '@robes/db';
import { describe, expect, it, vi } from 'vitest';
import { JobError } from '../runtime';
import { createLookRenderHandler } from './look-render';

const USER = verifiedUserId('11111111-1111-4111-8111-111111111111');
const LOOK = '55555555-5555-4555-8555-555555555555';
const ASSET = '33333333-3333-4333-8333-333333333333';
const NEW_ASSET = '44444444-4444-4444-8444-444444444444';
// The render key names the model it stands on: `{cellId}@{style}:{rack}`.
const KEY = 'w-s3-h1-nt@v2:rack1';

function setup(
  opts: {
    cellStatus?: string;
    renderKey?: string;
    asked?: string;
    pieces?: object[];
    twin?: object;
    pictureNote?: string | null;
    proposals?: object[];
    ready?: string[];
    catalog?: Record<string, string>;
    anchor?: object | null;
    anchorAssetId?: string | null;
    fresh?: boolean;
    styling?: Record<string, string>;
  } = {},
) {
  const model = {
    look: vi.fn(async () => ({
      look: {
        id: LOOK,
        name: 'Office',
        renderKey: opts.renderKey ?? KEY,
        renderStatus: 'pending',
        styling: opts.styling ?? { 'piece-coat': 'worn open' },
        pictureNote: opts.pictureNote ?? null,
        proposals: opts.proposals ?? [],
        renderAnchor: opts.anchor ?? null,
        renderAnchorAssetId: opts.anchorAssetId ?? null,
      },
      pieces: opts.pieces ?? [
        {
          id: 'piece-coat',
          label: 'Camel coat',
          category: 'Outerwear',
          color: 'Camel',
          brand: null,
          imageAssetId: ASSET,
          assetStatus: 'ready',
        },
        {
          label: 'Loafers',
          category: 'Shoes',
          color: null,
          brand: null,
          imageAssetId: null,
          assetStatus: null,
        },
      ],
    })),
    cell: vi.fn(async (key: string) => ({
      id: key,
      status: opts.cellStatus ?? 'ready',
      bucketKey: `catalog/avatar/${key}.png`,
      contentType: 'image/png',
    })),
    setRender: vi.fn(async () => true),
    failRender: vi.fn(async () => {}),
    model: vi.fn(async () => opts.twin),
    readyAssets: vi.fn(async (_u: string, ids: readonly string[]) => {
      const ready = new Set([...(opts.ready ?? []), ...Object.keys(opts.catalog ?? {})]);
      return new Map(
        ids.filter((id) => ready.has(id)).map((id) => [id, opts.catalog?.[id] ?? null]),
      );
    }),
  };
  const storage = {
    getObject: vi.fn(async (_key: string) => new Uint8Array([1])),
    putObject: vi.fn(async () => {}),
  };
  const styling = {
    createGeneratedAsset: vi.fn(async () => NEW_ASSET),
    discardGenerated: vi.fn(async () => {}),
  };
  const ai = createFakeProvider();
  const generateImage = vi.spyOn(ai, 'generateImage');
  const handler = createLookRenderHandler({
    ai,
    storage,
    styling: styling as never,
    frames: {} as never,
    model: model as never,
    ledger: { record: vi.fn(async () => {}) },
    onGenerated: vi.fn(async () => {}),
  });
  const run = () =>
    handler.run({
      jobId: '66666666-6666-4666-8666-666666666666',
      userId: USER,
      input: {
        target: 'look',
        lookId: LOOK,
        renderKey: opts.asked ?? KEY,
        ...(opts.fresh ? { fresh: true } : {}),
      },
      signal: new AbortController().signal,
      writeStage: vi.fn(async () => {}),
      isCancelled: async () => false,
    });
  return { run, model, storage, generateImage, styling };
}

describe('look_render on her model', () => {
  // D1 (Annie, 26 Nov): every piece on the look is drawn, filed or not.
  it('draws the proposals too: a found piece from its crop, a prompt-added piece from its name', async () => {
    const CROP = '77777777-7777-4777-8777-777777777777';
    const ELSE = '88888888-8888-4888-8888-888888888888';
    const { run, model, storage, generateImage } = setup({
      pieces: [
        {
          id: 'piece-coat',
          label: 'Camel coat',
          category: 'Outerwear',
          color: 'Camel',
          brand: null,
          imageAssetId: ASSET,
          assetStatus: 'ready',
        },
      ],
      proposals: [
        {
          key: 'p-jeans',
          name: 'Straight blue jeans',
          category: 'Bottoms',
          color: 'Blue',
          brand: '',
          capture: { readId: ELSE, index: 1, cropAssetId: CROP },
        },
        { key: 'p-loafers', name: 'Black loafers', category: 'Other', brand: 'Sézane' },
        // A photo that is not a ready asset of hers is drawn from its words.
        { key: 'p-scarf', name: 'Silk scarf', category: 'Accessories', stillAssetId: ELSE },
      ],
      ready: [CROP],
    });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(model.readyAssets).toHaveBeenCalledWith(USER, [CROP, ELSE]);
    expect(storage.getObject).toHaveBeenCalledWith(`media/${USER}/${CROP}/cutout.jpg`);
    expect(storage.getObject).not.toHaveBeenCalledWith(`media/${USER}/${ELSE}/cutout.jpg`);
    const req = generateImage.mock.calls[0]?.[0];
    expect(req?.references).toHaveLength(3);
    expect(req?.prompt).toContain('- IMAGE 2: the Camel coat');
    expect(req?.prompt).toContain('- IMAGE 3: the Straight blue jeans');
    expect(req?.prompt).toContain('- the Black loafers (Shoes by Sézane)');
    expect(req?.prompt).toContain('- the Silk scarf');
  });

  // Staging, 2 Dec 2026: a seeded look drawn on her model lost the dress's sleeves and turned
  // black pumps brown — every piece went by its name, its picture never sent.
  it('sends a seeded piece’s still from the shared catalog, and a Shop find’s picture', async () => {
    const STILL = '99999999-9999-4999-8999-999999999999';
    const fetcher = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(new Uint8Array([7, 7]), { headers: { 'content-type': 'image/webp' } }),
    );
    vi.stubGlobal('fetch', fetcher);
    try {
      const { run, storage, generateImage } = setup({
        pieces: [],
        proposals: [
          {
            key: 'p-dress',
            name: 'Plisse Metallic Maxi Dress, Silver',
            category: 'Dresses',
            brand: 'Never Fully Dressed',
            stillAssetId: STILL,
          },
          {
            key: 'p-pump',
            name: 'Penelope High Pump',
            category: 'Shoes',
            brand: 'The Row',
            picture: 'https://cdn.trychannel3.com/p/penelope.webp',
          },
          // A picture anywhere but the Shop's CDN is never fetched.
          { key: 'p-bag', name: 'Bag', category: 'Bags', picture: 'https://evil.example/x.jpg' },
        ],
        catalog: { [STILL]: 'catalog/seeds/xmas-2026/xmas-05-1' },
      });
      await expect(run()).resolves.toEqual({ status: 'succeeded' });
      expect(storage.getObject).toHaveBeenCalledWith(
        'catalog/seeds/xmas-2026/xmas-05-1/master.jpg',
      );
      expect(storage.getObject).not.toHaveBeenCalledWith(`media/${USER}/${STILL}/master.jpg`);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(fetcher.mock.calls[0]?.[0]).toBe('https://cdn.trychannel3.com/p/penelope.webp');
      const req = generateImage.mock.calls[0]?.[0];
      expect(req?.references?.map((r) => r.mimeType)).toEqual([
        'image/png',
        'image/jpeg',
        'image/webp',
      ]);
      expect(req?.prompt).toContain('- IMAGE 2: the Plisse Metallic Maxi Dress, Silver');
      expect(req?.prompt).toContain('- IMAGE 3: the Penelope High Pump');
      expect(req?.prompt).toContain('- the Bag');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // Annie, 3 Dec 2026: her heels saved from the Shop to her wardrobe are drawn from the
  // catalogue's picture, the most accurate picture of the piece, before any photo of hers.
  it('draws her piece saved from the Shop from the catalogue picture', async () => {
    const fetcher = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(new Uint8Array([7, 7]), { headers: { 'content-type': 'image/webp' } }),
    );
    vi.stubGlobal('fetch', fetcher);
    try {
      const { run, storage, generateImage } = setup({
        pieces: [
          {
            id: 'piece-pump',
            label: 'Penelope High Pump',
            category: 'Shoes',
            color: 'Black',
            brand: 'The Row',
            imageAssetId: ASSET,
            assetStatus: 'ready',
            pictureUrl: 'https://cdn.trychannel3.com/p/penelope.webp',
          },
        ],
      });
      await expect(run()).resolves.toEqual({ status: 'succeeded' });
      expect(fetcher.mock.calls[0]?.[0]).toBe('https://cdn.trychannel3.com/p/penelope.webp');
      // Her photo of it is not read: the catalogue's picture stands for the piece.
      expect(
        (storage.getObject.mock.calls as unknown[][]).some(([key]) => String(key).includes(ASSET)),
      ).toBe(false);
      const req = generateImage.mock.calls[0]?.[0];
      expect(req?.references?.map((r) => r.mimeType)).toEqual(['image/png', 'image/webp']);
      expect(req?.prompt).toContain('- IMAGE 2: the Penelope High Pump');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // Jenny, 7 Dec 2026: a hanger shot read "cropped" and drawn so (avatar v16 takes the read's words
  // off). A name's length is drawn as a fact only from the 9 Dec read on (Annie, 10 Dec: before it
  // Robes guessed lengths from hanger photos); an older one is left to the photograph.
  const jacket = {
    id: 'piece-jacket',
    label: 'Black cropped velvet jacket',
    category: 'Outerwear',
    color: 'Black',
    brand: null,
    imageAssetId: ASSET,
    assetStatus: 'ready',
    shape: ['Cropped', 'Tailored'],
  };

  it('takes an older read’s length words off a piece drawn from her own photo of it', async () => {
    const { run, generateImage } = setup({
      pieces: [{ ...jacket, createdAt: new Date('2026-12-07T16:29:48Z') }],
    });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    const prompt = generateImage.mock.calls[0]?.[0]?.prompt ?? '';
    expect(prompt).toContain('- IMAGE 2: the Black velvet jacket');
    expect(prompt).toContain('Its shape: Tailored.');
    expect(prompt).not.toMatch(/cropped/i);
  });

  it('draws the length a newer read’s name says, as a fact', async () => {
    const { run, generateImage } = setup({
      pieces: [{ ...jacket, createdAt: new Date('2026-12-10T09:00:00Z') }],
    });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    const prompt = generateImage.mock.calls[0]?.[0]?.prompt ?? '';
    expect(prompt).toContain('Its shape: Tailored.');
    expect(prompt).toContain(
      'Its length, as she set it: cropped, the hem above the natural waist.',
    );
    expect(prompt.match(/cropped/gi)).toHaveLength(1);
  });

  it('draws her own length over the one its name says', async () => {
    const { run, generateImage } = setup({
      pieces: [
        {
          id: 'piece-skirt',
          label: 'Black velvet midi pencil skirt',
          category: 'Bottoms',
          color: 'Black',
          brand: null,
          imageAssetId: ASSET,
          assetStatus: 'ready',
          length: 'ankle',
        },
      ],
    });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    const prompt = generateImage.mock.calls[0]?.[0]?.prompt ?? '';
    expect(prompt).toContain('ankle-length, the hem at the ankle.');
    expect(prompt).not.toContain('midi');
  });

  it('draws a look whose pieces are all found in her photograph, none filed', async () => {
    const { run, generateImage } = setup({
      pieces: [],
      proposals: [{ key: 'p-stripe', name: 'Striped top', category: 'Tops' }],
    });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(generateImage.mock.calls[0]?.[0]?.prompt).toContain('- the Striped top');
  });

  it('draws nothing for a look with no pieces and no proposals', async () => {
    const { run, model, generateImage } = setup({ pieces: [] });
    await expect(run()).rejects.toEqual(new JobError('empty_look'));
    expect(model.failRender).toHaveBeenCalledWith(USER, LOOK, KEY);
    expect(generateImage).not.toHaveBeenCalled();
  });

  it('re-feeds her model cell first, then her piece photos, and lands the render on the look', async () => {
    const { run, model, storage, generateImage } = setup();
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(storage.getObject).toHaveBeenNthCalledWith(1, 'catalog/avatar/w-s3-h1-nt@v2.png');
    // Her piece cut out of its photograph, where one is stored (else the rectangle: piece-photo).
    expect(storage.getObject).toHaveBeenNthCalledWith(2, `media/${USER}/${ASSET}/cutout.jpg`);
    const req = generateImage.mock.calls[0]?.[0];
    expect(req?.references?.map((r) => r.mimeType)).toEqual(['image/png', 'image/jpeg']);
    expect(req?.prompt).toContain('- IMAGE 2: the Camel coat');
    expect(req?.prompt).toContain('- the Loafers');
    expect(model.setRender).toHaveBeenCalledWith(
      USER,
      LOOK,
      KEY,
      NEW_ASSET,
      expect.objectContaining({ on: 'w-s3-h1-nt@v2' }),
    );
  });

  it('discards a render that lands after her model or rack changed, or she deleted her twin', async () => {
    const { run, model, styling } = setup();
    model.setRender.mockResolvedValueOnce(false);
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(styling.discardGenerated).toHaveBeenCalledWith(USER, NEW_ASSET);
  });

  it('spends nothing when the render was superseded or there is no model yet', async () => {
    const stale = setup({ renderKey: 'k2' });
    await expect(stale.run()).rejects.toEqual(new JobError('superseded'));
    expect(stale.generateImage).not.toHaveBeenCalled();
    // A key that names no catalog cell draws nothing.
    const none = setup({ renderKey: 'nonsense:rack1', asked: 'nonsense:rack1' });
    await expect(none.run()).rejects.toEqual(new JobError('model_not_ready'));
    expect(none.generateImage).not.toHaveBeenCalled();
  });

  it('stands a draft on the Robes model the key names while she has none of her own', async () => {
    const key = 'm-r4@v2:rack1';
    const { run, model, storage, generateImage } = setup({ renderKey: key, asked: key });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(model.cell).toHaveBeenCalledWith('m-r4@v2');
    expect(storage.getObject).toHaveBeenNthCalledWith(1, 'catalog/avatar/m-r4@v2.png');
    expect(generateImage.mock.calls[0]?.[0]?.prompt).toContain('Keep the SAME man');
  });

  it('fails the render (so she can ask again) when her model cell is not ready', async () => {
    const { run, model, generateImage } = setup({ cellStatus: 'pending' });
    await expect(run()).rejects.toEqual(new JobError('model_not_ready'));
    expect(model.failRender).toHaveBeenCalledWith(USER, LOOK, KEY);
    expect(generateImage).not.toHaveBeenCalled();
  });
});

describe('look_render on her model: how a piece is worn', () => {
  it('rides the garment line', async () => {
    const { run, generateImage } = setup();
    await run();
    expect(generateImage.mock.calls[0]?.[0].prompt).toContain(wornLine('worn open'));
  });
});

// D21: her picture note, read from the look, styles the picture and never the rack.
describe('look_render on her model: her picture note', () => {
  it('rides the prompt as styling for the picture, the pieces unchanged', async () => {
    const { run, generateImage, model } = setup({ pictureNote: 'sleeves rolled up' });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    const prompt = generateImage.mock.calls[0]?.[0].prompt ?? '';
    expect(prompt).toContain('<user_input>\nsleeves rolled up\n</user_input>');
    expect(prompt).toContain('never adds, removes or substitutes a piece');
    expect(prompt).toContain('- IMAGE 2: the Camel coat');
    expect(prompt).toContain('- the Loafers');
    expect(model.setRender).toHaveBeenCalledWith(
      USER,
      LOOK,
      KEY,
      NEW_ASSET,
      expect.objectContaining({ on: 'w-s3-h1-nt@v2' }),
    );
  });

  it('discards a render that lands after her model or rack changed, or she deleted her twin', async () => {
    const { run, model, styling } = setup();
    model.setRender.mockResolvedValueOnce(false);
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(styling.discardGenerated).toHaveBeenCalledWith(USER, NEW_ASSET);
  });

  it('says nothing of a note when the look has none', async () => {
    const { run, generateImage } = setup();
    await run();
    expect(generateImage.mock.calls[0]?.[0].prompt).not.toContain('HER NOTE');
  });
});

describe('look_render on her twin', () => {
  const TWIN = '77777777-7777-4777-8777-777777777777';
  const FACE = '88888888-8888-4888-8888-888888888888';
  const row = {
    genderIdentity: 'woman',
    avatarPrefs: {},
    heightCm: null,
    sizeUk: 12,
    bustBand: null,
    bustCup: null,
    bustCm: null,
    waistCm: null,
    ageBand: null,
    bodyType: null,
    headshotAssetId: FACE,
    skinHex: null,
    hairHex: null,
    twinAssetId: TWIN,
  };

  it('feeds the twin, then her close-up, then her pieces, with her figure in words', async () => {
    const key = 'twin:abc:rack';
    const { run, storage, generateImage } = setup({ renderKey: key, asked: key, twin: row });
    await expect(run()).resolves.toEqual({ status: 'succeeded' });
    expect(storage.getObject).toHaveBeenNthCalledWith(1, `media/${USER}/${TWIN}/master.jpg`);
    expect(storage.getObject).toHaveBeenNthCalledWith(2, `media/${USER}/${FACE}/master.jpg`);
    const req = generateImage.mock.calls[0]?.[0];
    expect(req?.references).toHaveLength(3);
    expect(req?.prompt).toContain('IMAGE 2 is a close-up photograph of the same person');
    expect(req?.prompt).toContain('- IMAGE 3: the Camel coat');
    expect(req?.prompt).toContain('Her figure, as IMAGE 1 shows it: an average frame.');
  });

  it('fails the render when the twin is gone', async () => {
    const key = 'twin:abc:rack';
    const { run, model, generateImage } = setup({
      renderKey: key,
      asked: key,
      twin: { ...row, twinAssetId: null },
    });
    await expect(run()).rejects.toEqual(new JobError('model_not_ready'));
    expect(model.failRender).toHaveBeenCalled();
    expect(generateImage).not.toHaveBeenCalled();
  });
});

// Avatar v20 (Abby, 12 Dec 2026: a redraw after her bag was swapped brought the dress back long).
describe('look_render on her model: a redraw keeps the picture she has', () => {
  const ANCHOR = '99999999-9999-4999-8999-999999999999';
  const coat = {
    key: 'piece-coat',
    name: 'Camel coat',
    category: 'Outerwear',
    styled: 'worn open',
  };
  const loafers = { key: 'name:Loafers', name: 'Loafers', category: 'Shoes', styled: null };
  const boots = { key: 'name:Boots', name: 'Boots', category: 'Shoes', styled: null };
  const on = 'w-s3-h1-nt@v2';

  it('records the rack a fresh picture was drawn on, so later redraws can anchor on it', async () => {
    const { run, model, generateImage } = setup();
    await run();
    expect(generateImage.mock.calls[0]?.[0].prompt).not.toContain('is the picture of this look');
    expect(model.setRender).toHaveBeenCalledWith(USER, LOOK, KEY, NEW_ASSET, {
      on,
      note: null,
      rack: [coat, loafers],
    });
  });

  it('anchors on the last fresh picture, sent last, with what changed since; the anchor stays', async () => {
    const { run, model, storage, generateImage } = setup({
      anchor: { on, note: null, rack: [coat, boots] },
      anchorAssetId: ANCHOR,
    });
    await run();
    expect(storage.getObject).toHaveBeenCalledWith(`media/${USER}/${ANCHOR}/master.jpg`);
    const req = generateImage.mock.calls[0]?.[0];
    const n = req?.references?.length ?? 0;
    expect(req?.prompt).toContain(`IMAGE ${n} is the picture of this look she already has`);
    expect(req?.prompt).toContain('only this has changed: the Boots is replaced by the Loafers.');
    expect(model.setRender).toHaveBeenCalledWith(USER, LOOK, KEY, NEW_ASSET, undefined);
  });

  it('shows the same picture again, drawing nothing, when the rack is back as it was', async () => {
    const { run, model, generateImage } = setup({
      anchor: { on, note: null, rack: [loafers, coat] },
      anchorAssetId: ANCHOR,
    });
    await run();
    expect(generateImage).not.toHaveBeenCalled();
    expect(model.setRender).toHaveBeenCalledWith(USER, LOOK, KEY, ANCHOR);
  });

  it('draws fresh when asked, on another model, with another note, or past three changes', async () => {
    const many = [1, 2, 3, 4].map((i) => ({ key: `x${i}`, name: `Piece ${i}`, category: 'Bags' }));
    for (const o of [
      { fresh: true, anchor: { on, note: null, rack: [coat, boots] } },
      { anchor: { on: 'w-s1-h1-nt@v2', note: null, rack: [coat, boots] } },
      { anchor: { on, note: 'outdoors', rack: [coat, boots] } },
      { anchor: { on, note: null, rack: many } },
      { anchor: { on, rack: 'not a rack' } },
    ]) {
      const { run, model, generateImage } = setup({ ...o, anchorAssetId: ANCHOR });
      await run();
      expect(generateImage.mock.calls[0]?.[0].prompt).not.toContain('is the picture of this look');
      expect(model.setRender).toHaveBeenCalledWith(
        USER,
        LOOK,
        KEY,
        NEW_ASSET,
        expect.objectContaining({ on }),
      );
    }
  });

  it('draws fresh when the look is cut down to one piece (no NOTHING UNLISTED to anchor before)', async () => {
    // Rachel, 18 Dec: dress, coat, tights and pumps cut to the dress; the redraw failed outright.
    const { run, model, generateImage } = setup({
      anchor: { on, note: null, rack: [coat, loafers] },
      anchorAssetId: ANCHOR,
      pieces: [
        {
          id: 'piece-coat',
          label: 'Camel coat',
          category: 'Outerwear',
          color: 'Camel',
          brand: null,
          imageAssetId: ASSET,
          assetStatus: 'ready',
        },
      ],
    });
    await run();
    const req = generateImage.mock.calls[0]?.[0];
    expect(req?.prompt).not.toContain('is the picture of this look');
    expect(req?.references?.length).toBe(2);
    expect(model.setRender).toHaveBeenCalledWith(USER, LOOK, KEY, NEW_ASSET, {
      on,
      note: null,
      rack: [coat],
    });
    expect(model.failRender).not.toHaveBeenCalled();
  });

  it('fails the render, never leaving it pending, when something breaks before the draw', async () => {
    const { run, model, storage } = setup();
    storage.getObject.mockImplementation(async () => {
      throw new Error('storage down');
    });
    model.cell.mockImplementation(async () => {
      throw new Error('db down');
    });
    await expect(run()).rejects.toThrow();
    expect(model.failRender).toHaveBeenCalledWith(USER, LOOK, KEY);
  });

  // Annie, 19 Dec 2026: her jumper set to cropped after its picture was drawn; the redraw that
  // added a camisole kept it long.
  it('draws fresh when a length changed since the picture, and records the length', async () => {
    const jumperRow = {
      id: 'piece-jumper',
      label: 'Green ribbed crew neck jumper',
      category: 'Tops',
      categoryL2: 'Jumpers & sweaters',
      categoryL3: 'Crew neck jumper',
      color: 'Forest',
      brand: null,
      imageAssetId: null,
      assetStatus: null,
      length: 'cropped',
      createdAt: new Date('2026-12-10T00:00:00Z'),
    };
    const was = {
      key: 'piece-jumper',
      name: 'Green ribbed crew neck jumper',
      category: 'Tops',
      styled: null,
    };
    const { run, model, generateImage } = setup({
      anchor: { on, note: null, rack: [was, loafers] },
      anchorAssetId: ANCHOR,
      pieces: [
        jumperRow,
        {
          label: 'Loafers',
          category: 'Shoes',
          color: null,
          brand: null,
          imageAssetId: null,
          assetStatus: null,
        },
      ],
    });
    await run();
    expect(generateImage.mock.calls[0]?.[0].prompt).not.toContain('is the picture of this look');
    expect(model.setRender).toHaveBeenCalledWith(
      USER,
      LOOK,
      KEY,
      NEW_ASSET,
      expect.objectContaining({
        rack: [
          expect.objectContaining({
            key: 'piece-jumper',
            length: expect.stringContaining('cropped'),
          }),
          loafers,
        ],
      }),
    );
  });

  // Annie, 19 Dec 2026: her camisole is on the look so she knows to wear it, never to be seen.
  it('leaves a piece she wears hidden out of the drawing, its photo and the rack it records', async () => {
    const { run, model, generateImage } = setup({
      styling: { 'piece-coat': 'hidden under the jacket' },
    });
    await run();
    const req = generateImage.mock.calls[0]?.[0];
    expect(req?.prompt).not.toContain('Camel coat');
    expect(req?.prompt).toContain('Loafers');
    expect(req?.references?.length).toBe(1);
    expect(model.setRender).toHaveBeenCalledWith(USER, LOOK, KEY, NEW_ASSET, {
      on,
      note: null,
      rack: [loafers],
    });
  });

  it('draws fresh when the anchor picture cannot be read', async () => {
    const { run, storage, generateImage } = setup({
      anchor: { on, note: null, rack: [coat, boots] },
      anchorAssetId: ANCHOR,
    });
    storage.getObject.mockImplementation(async (key: string) => {
      if (key.includes(ANCHOR)) throw new Error('gone');
      return new Uint8Array([1]);
    });
    await run();
    expect(generateImage.mock.calls[0]?.[0].prompt).not.toContain('is the picture of this look');
  });
});
