import { ApiError } from '@robes/api';
import {
  NotAdmin,
  NotHerPiece,
  StylistLookEmpty,
  StylistSetClosed,
  StylistSetNotReady,
  StylistSetTaken,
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
  },
  capacity: { isExhausted: vi.fn() },
};
const createAndEnqueueJob = vi.fn();
const searchShop = vi.fn();
vi.mock('./db', () => ({ repos }));
vi.mock('./jobs', () => ({ createAndEnqueueJob }));
vi.mock('./shop', () => ({ searchShop }));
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
    repos.stylist.claim.mockRejectedValue(new StylistSetTaken(null));
    await expect(stylist.claim(actor, her)).rejects.toMatchObject({ code: 'conflict' });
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
    repos.stylist.shopFor.mockResolvedValue(null);
    for (const p of [
      stylist.claim(actor, her),
      stylist.style(actor, her),
      stylist.bench(actor, setId),
      stylist.abandon(actor, setId),
      stylist.send(actor, setId, { lookIds: [lookId] }),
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
