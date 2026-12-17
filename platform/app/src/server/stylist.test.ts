import { ApiError } from '@robes/api';
import {
  NotAdmin,
  NotHerPiece,
  StylistLookEmpty,
  StylistSetClosed,
  StylistSetFull,
  StylistSetNotReady,
  verifiedUserId,
} from '@robes/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const repos = {
  stylist: {
    members: vi.fn(),
    claim: vi.fn(),
    style: vi.fn(),
    bench: vi.fn(),
    patchLook: vi.fn(),
    claimFrame: vi.fn(),
    frameJob: vi.fn(),
    releaseFrame: vi.fn(),
    shopFor: vi.fn(),
    abandon: vi.fn(),
    send: vi.fn(),
    addLook: vi.fn(),
    addFor: vi.fn(),
    photo: vi.fn(),
    link: vi.fn(),
  },
  capacity: { isExhausted: vi.fn() },
  consents: { current: vi.fn(async () => ({ ai_processing: true })) },
  assets: { createPending: vi.fn(), getManyForUser: vi.fn() },
  inbox: { getHeld: vi.fn() },
};
const uploadDeps = {
  storage: { presignPut: vi.fn(), head: vi.fn() },
  onUploaded: vi.fn(),
};
const fetcherTransport = vi.fn((_url: string) => ({ send: vi.fn() }));
const createAndEnqueueJob = vi.fn();
const searchShop = vi.fn();
vi.mock('./db', () => ({ repos }));
vi.mock('./jobs', () => ({ createAndEnqueueJob }));
vi.mock('./shop', () => ({ searchShop }));
vi.mock('./upload-deps', () => ({ uploadDeps }));
vi.mock('./imports', () => ({ fetcherTransport }));
vi.mock('./media', () => ({
  mediaDelivery: { url: async (key: string) => `https://media.test/${key}?sig=1` },
}));

const stylist = await import('./stylist');
const actor = { admin: verifiedUserId('11111111-1111-4111-8111-111111111111'), ip: '1.2.3.4' };
const her = '22222222-2222-4222-8222-222222222222';
const lookId = '33333333-3333-4333-8333-333333333333';
const setId = '44444444-4444-4444-8444-444444444444';
const coat = '55555555-5555-4555-8555-555555555555';

const lookRow = (over: Record<string, unknown> = {}) => ({
  id: lookId,
  setId,
  userId: her,
  position: 0,
  name: 'Camel, sharpened',
  note: null,
  pieces: [{ pieceId: coat, role: 'anchor' }],
  proposals: [],
  styling: {},
  tags: [],
  seasons: ['autumn'],
  frameAssetId: null,
  frameKey: null,
  renderStatus: null,
  stoodOn: null,
  sentLookId: null,
  frame: null,
  ...over,
});

beforeEach(() => vi.clearAllMocks());

describe('the workbench refusals', () => {
  it('answers 403, 409 and 400 for the repository’s refusals, never 500', async () => {
    repos.stylist.members.mockRejectedValue(new NotAdmin());
    await expect(stylist.members(actor)).rejects.toMatchObject({ code: 'forbidden' });
    repos.stylist.addLook.mockRejectedValue(new StylistSetFull());
    await expect(stylist.addLook(actor, setId)).rejects.toMatchObject({ code: 'conflict' });
    repos.stylist.patchLook.mockRejectedValue(new StylistSetClosed());
    await expect(stylist.updateLook(actor, lookId, { name: 'x' })).rejects.toMatchObject({
      code: 'conflict',
    });
    repos.stylist.patchLook.mockRejectedValue(new NotHerPiece([coat]));
    await expect(stylist.updateLook(actor, lookId, {})).rejects.toMatchObject({
      code: 'invalid_input',
      extra: { details: { pieceIds: [coat] } },
    });
    repos.stylist.claimFrame.mockRejectedValue(new StylistLookEmpty());
    await expect(stylist.drawLook(actor, lookId)).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('answers 404 when there is nothing by that id', async () => {
    repos.stylist.claim.mockResolvedValue(null);
    repos.stylist.style.mockResolvedValue(undefined);
    repos.stylist.bench.mockResolvedValue(null);
    repos.stylist.abandon.mockResolvedValue(false);
    repos.stylist.send.mockResolvedValue(null);
    repos.stylist.addLook.mockResolvedValue(null);
    repos.stylist.shopFor.mockResolvedValue(null);
    for (const p of [
      stylist.claim(actor, her),
      stylist.style(actor, her),
      stylist.bench(actor, setId),
      stylist.abandon(actor, setId),
      stylist.send(actor, setId, { lookIds: [lookId] }),
      stylist.addLook(actor, setId),
      stylist.shopFor(actor, setId, 'loafers'),
    ]) {
      await expect(p).rejects.toMatchObject({ code: 'not_found' });
    }
    expect(searchShop).not.toHaveBeenCalled();
  });
});

describe('sending the set', () => {
  it('says which looks still need what, as bad input, and reads nothing', async () => {
    repos.stylist.send.mockRejectedValue(
      new StylistSetNotReady([{ position: 1, reasons: ['name', 'picture'] }]),
    );
    await expect(stylist.send(actor, setId, { lookIds: [lookId] })).rejects.toMatchObject({
      code: 'invalid_input',
      extra: { details: { looks: [{ position: 1, reasons: ['name', 'picture'] }] } },
    });
    repos.stylist.send.mockRejectedValue(new StylistSetClosed());
    await expect(stylist.send(actor, setId, { lookIds: [lookId] })).rejects.toMatchObject({
      code: 'conflict',
    });
    expect(repos.stylist.bench).not.toHaveBeenCalled();
  });

  it('answers with the workbench as sent', async () => {
    repos.stylist.send.mockResolvedValue([lookId]);
    const sentAt = new Date('2026-12-10T18:00:00Z');
    repos.stylist.bench.mockResolvedValue({
      set: { id: setId, userId: her, status: 'sent', sentAt, claimedBy: actor.admin },
      member: { firstName: 'Dee', twinAssetId: null },
      tags: [],
      looks: [],
      pieces: [],
      wishlist: [],
    });
    const out = await stylist.send(actor, setId, { lookIds: [lookId] });
    expect(repos.stylist.send).toHaveBeenCalledWith(actor, setId, [lookId]);
    expect(out.set).toEqual({
      id: setId,
      status: 'sent',
      sentAt: sentAt.toISOString(),
      mine: true,
    });
  });
});

describe('a look on the workbench', () => {
  it('says whether it was sent', async () => {
    repos.stylist.patchLook.mockResolvedValue(lookRow({ sentLookId: lookId }));
    expect((await stylist.updateLook(actor, lookId, {})).sent).toBe(true);
  });

  it('builds each piece to find as Robes does, keeping a key it was given', async () => {
    repos.stylist.patchLook.mockResolvedValue(lookRow());
    await stylist.updateLook(actor, lookId, {
      proposals: [
        { key: 'p_keep01', name: 'Loafers', category: 'Shoes', color: '', brand: 'Aeyde' } as never,
        { name: 'Silk scarf', category: 'Accessories' } as never,
      ],
    });
    const sent = repos.stylist.patchLook.mock.calls[0]?.[2].proposals;
    expect(sent[0]).toMatchObject({
      key: 'p_keep01',
      name: 'Loafers',
      brand: 'Aeyde',
      wishlisted: false,
      wishlistItemId: null,
    });
    expect(sent[1].key).toEqual(expect.any(String));
    expect(sent[1]).toMatchObject({ name: 'Silk scarf', retailerHint: '', role: null });
  });

  it('says how each piece on the rack is worn, and only for a piece on it', async () => {
    repos.stylist.patchLook.mockResolvedValue(
      lookRow({ styling: { [coat]: 'Over the shoulders', gone: 'Tucked' } }),
    );
    const out = await stylist.updateLook(actor, lookId, {
      styling: { [coat]: 'Over the shoulders' },
    });
    expect(out.styling).toEqual({ [coat]: 'Over the shoulders' });
    expect(repos.stylist.patchLook.mock.calls[0]?.[2].styling).toEqual({
      [coat]: 'Over the shoulders',
    });
  });

  it('says a drawing is stale once the rack has changed since it was drawn', async () => {
    repos.stylist.patchLook.mockResolvedValue(
      lookRow({ frameAssetId: coat, frameKey: 'an-older-rack', renderStatus: 'ready' }),
    );
    const out = await stylist.updateLook(actor, lookId, { name: 'Camel' });
    expect(out.frame).toMatchObject({ status: 'ready', stale: true });
    expect(out.sent).toBe(false);
  });
});

describe('drawing a look on her', () => {
  it('queues look_render as her job, with no quota of hers, and records it', async () => {
    repos.stylist.claimFrame.mockResolvedValue({ claimed: true, userId: her, frameKey: 'k1' });
    repos.capacity.isExhausted.mockResolvedValue(false);
    createAndEnqueueJob.mockResolvedValue({ jobId: 'job-1', status: 'queued' });
    expect(await stylist.drawLook(actor, lookId)).toEqual({ status: 'pending' });
    expect(createAndEnqueueJob).toHaveBeenCalledWith(her, {
      kind: 'look_render',
      input: { target: 'stylist', stylistLookId: lookId, frameKey: 'k1' },
    });
    expect(repos.stylist.frameJob).toHaveBeenCalledWith(actor, lookId, 'k1', 'job-1');
    expect(repos.stylist.releaseFrame).not.toHaveBeenCalled();
  });

  it('returns a rack drawn or drawing already without queuing another', async () => {
    repos.stylist.claimFrame.mockResolvedValue({
      claimed: false,
      userId: her,
      frameKey: 'k1',
      status: 'ready',
      jobId: 'job-1',
    });
    expect(await stylist.drawLook(actor, lookId)).toEqual({ status: 'ready' });
    expect(createAndEnqueueJob).not.toHaveBeenCalled();
  });

  it('gives the claim back when nothing could start', async () => {
    repos.stylist.claimFrame.mockResolvedValue({ claimed: true, userId: her, frameKey: 'k1' });
    repos.capacity.isExhausted.mockResolvedValue(true);
    await expect(stylist.drawLook(actor, lookId)).rejects.toBeInstanceOf(ApiError);
    expect(repos.stylist.releaseFrame).toHaveBeenCalledWith(actor, lookId, 'k1');

    repos.capacity.isExhausted.mockResolvedValue(false);
    createAndEnqueueJob.mockRejectedValue(new Error('queue down'));
    await expect(stylist.drawLook(actor, lookId)).rejects.toThrow('queue down');
    expect(repos.stylist.releaseFrame).toHaveBeenCalledTimes(2);
  });
});

describe('the Shop for her', () => {
  it('searches as her account, named by the set and never by the request', async () => {
    repos.stylist.shopFor.mockResolvedValue(her);
    searchShop.mockResolvedValue({ items: [] });
    expect(await stylist.shopFor(actor, setId, 'black loafers')).toEqual({ items: [] });
    expect(searchShop).toHaveBeenCalledWith(her, 'black loafers');
  });
});

describe('the members list', () => {
  it('names her model and whether the open set is this stylist’s', async () => {
    repos.stylist.members.mockResolvedValue([
      {
        id: her,
        email: 'dee@example.test',
        createdAt: new Date('2026-12-01T10:00:00Z'),
        firstName: 'Dee',
        twinAssetId: coat,
        setId,
        claimedBy: actor.admin,
        claimedByName: 'Liberty',
        pieces: 12,
        looks: 2,
        inspiration: 3,
      },
    ]);
    expect((await stylist.members(actor)).items[0]).toEqual({
      id: her,
      email: 'dee@example.test',
      name: 'Dee',
      pieces: 12,
      looks: 2,
      inspiration: 3,
      model: 'twin',
      signedUpAt: '2026-12-01T10:00:00.000Z',
      set: { id: setId, holder: 'Liberty', mine: true },
    });
  });
});

describe('adding to her wishlist by photo or link (Annie, 11 Dec)', () => {
  const assetId = '66666666-6666-4666-8666-666666666666';
  const jobId = '77777777-7777-4777-8777-777777777777';
  const inboxId = '88888888-8888-4888-8888-888888888888';
  const ready = {
    id: assetId,
    userId: her,
    kind: 'receipt',
    status: 'ready',
    renditions: { v: 1, master: { width: 800, height: 1000 }, widths: [240] },
    catalogBase: null,
  };

  it('asks her yes to photo reading first, and stores nothing without it', async () => {
    repos.stylist.addFor.mockResolvedValue(her);
    repos.consents.current.mockResolvedValue({ ai_processing: false });
    await expect(
      stylist.startPhoto(actor, setId, { contentType: 'image/jpeg', bytes: 1000 }),
    ).rejects.toMatchObject({
      code: 'forbidden',
      extra: { details: { reason: 'consent_required', consent: 'ai_processing' } },
    });
    await expect(
      stylist.startLink(actor, setId, { url: 'https://shop.test/p/1' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    expect(repos.assets.createPending).not.toHaveBeenCalled();
    expect(createAndEnqueueJob).not.toHaveBeenCalled();
  });

  it('stores the photo in her account as a wish’s, spending no quota of hers', async () => {
    repos.stylist.addFor.mockResolvedValue(her);
    repos.consents.current.mockResolvedValue({ ai_processing: true });
    repos.assets.createPending.mockResolvedValue({ id: assetId });
    uploadDeps.storage.presignPut.mockResolvedValue({
      method: 'PUT',
      url: 'https://bucket.test/put',
      headers: {},
      expiresAt: new Date('2026-12-11T12:00:00Z'),
    });
    const out = await stylist.startPhoto(actor, setId, { contentType: 'image/jpeg', bytes: 1000 });
    expect(out.assetId).toBe(assetId);
    expect(repos.assets.createPending).toHaveBeenCalledWith(her, {
      kind: 'wishlist',
      contentType: 'image/jpeg',
      bytes: 1000,
    });
    expect(uploadDeps.storage.presignPut.mock.calls[0]?.[0]).toContain(her);
  });

  it('is not found for a set that is not open, or a photo that is not hers', async () => {
    repos.stylist.addFor.mockResolvedValue(null);
    await expect(
      stylist.startPhoto(actor, setId, { contentType: 'image/jpeg', bytes: 1000 }),
    ).rejects.toMatchObject({ code: 'not_found' });
    repos.stylist.photo.mockResolvedValue(null);
    await expect(stylist.photo(actor, setId, assetId)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('completes a photo only once its bytes are in storage', async () => {
    repos.stylist.photo.mockResolvedValue({ ...ready, kind: 'wishlist', status: 'pending' });
    uploadDeps.storage.head.mockResolvedValue(null);
    await expect(stylist.completePhoto(actor, setId, assetId)).rejects.toMatchObject({
      code: 'conflict',
    });
    uploadDeps.storage.head.mockResolvedValue({ bytes: 1000 });
    expect(await stylist.completePhoto(actor, setId, assetId)).toEqual({
      assetId,
      status: 'pending',
      image: null,
    });
    expect(uploadDeps.onUploaded).toHaveBeenCalledOnce();
  });

  it('reads a pasted link as her own is, through the fetcher, naming the set', async () => {
    repos.stylist.addFor.mockResolvedValue(her);
    repos.consents.current.mockResolvedValue({ ai_processing: true });
    createAndEnqueueJob.mockResolvedValue({ jobId, status: 'queued' });
    expect(await stylist.startLink(actor, setId, { url: 'https://shop.test/p/1' })).toEqual({
      jobId,
    });
    expect(createAndEnqueueJob).toHaveBeenCalledWith(
      her,
      {
        kind: 'link_import',
        input: { url: 'https://shop.test/p/1', as: 'wishlist', stylistSetId: setId },
      },
      undefined,
      expect.anything(),
    );
    expect(fetcherTransport).toHaveBeenCalledWith('https://shop.test/p/1');
  });

  it('opens the form on what the page said, with its photo once stored', async () => {
    repos.stylist.link.mockResolvedValue({ userId: her, status: 'running', inboxId: null });
    expect(await stylist.linkPiece(actor, setId, jobId)).toEqual({
      status: 'working',
      piece: null,
    });
    repos.stylist.link.mockResolvedValue({ userId: her, status: 'succeeded', inboxId });
    repos.inbox.getHeld.mockResolvedValue({
      items: [
        {
          label: 'Leather loafers',
          brand: 'Gucci',
          price: 650,
          currency: 'GBP',
          sourceUrl: 'https://shop.test/p/1',
          categoryL2: 'Loafers',
          imageAssetId: assetId,
          photo: 'read',
        },
      ],
    });
    repos.assets.getManyForUser.mockResolvedValue([ready]);
    const out = await stylist.linkPiece(actor, setId, jobId);
    expect(out).toMatchObject({
      status: 'ready',
      piece: {
        name: 'Leather loafers',
        brand: 'Gucci',
        category: 'Shoes',
        price: '£650',
        url: 'https://shop.test/p/1',
        assetId,
        reading: false,
      },
    });
    expect(out.piece?.image).toContain(`media.test/`);
    expect(repos.inbox.getHeld).toHaveBeenCalledWith(her, inboxId);
  });

  it('says a link that could not be read failed', async () => {
    repos.stylist.link.mockResolvedValue({ userId: her, status: 'failed', inboxId: null });
    expect(await stylist.linkPiece(actor, setId, jobId)).toEqual({
      status: 'failed',
      piece: null,
    });
  });
});
