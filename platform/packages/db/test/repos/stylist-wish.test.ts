import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotAdmin, NotHerPiece } from '../../src/errors';
import type { UserId } from '../../src/ids';
import { createRepositories, createSystemRepositories } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

// Add to wishlist by photo or pasted link (Annie, 11 Dec): only for an open set, only her own
// photos of the kinds a piece to find carries, only links read for this set, every step audited.
const db = createTestDb();
const repos = createRepositories(db);
const { stylistFrames, styling, inboxIntake } = createSystemRepositories(db);
const { stylist } = repos;
let liberty: UserId;
let plain: UserId;
let dee: UserId;
let eve: UserId;
let setId: string;
let eveSetId: string;
let lookId: string;
let coat: string;

const as = (id: UserId) => ({ admin: id, ip: '203.0.113.7' });
const asset = async (userId: UserId, kind: 'wishlist' | 'receipt' | 'wardrobe') =>
  (await repos.assets.createPending(userId, { kind, contentType: 'image/jpeg', bytes: 1000 })).id;
const audits = (action: string) =>
  db
    .selectFrom('auditLog')
    .select(['actorId', 'subjectUserId'])
    .where('action', '=', action)
    .execute();

beforeAll(async () => {
  liberty = await createTestUser(db, 'Liberty Stylist');
  plain = await createTestUser(db, 'Pat Plain');
  dee = await createTestUser(db, 'Dee Member');
  eve = await createTestUser(db, 'Eve Member');
  await db.insertInto('adminUsers').values({ userId: liberty, role: 'stylist' }).execute();
  coat = (await repos.wardrobe.create(dee, { label: 'Camel coat' })).id;
  const set = await stylist.claim(as(liberty), dee);
  const eves = await stylist.claim(as(liberty), eve);
  if (!set || !eves) throw new Error('no set');
  setId = set.id;
  eveSetId = eves.id;
  lookId = set.looks[0]?.id ?? '';
});
afterAll(async () => {
  await deleteTestUsers(db, liberty, plain, dee, eve);
  await db.destroy();
});

describe('adding to her wishlist from the workbench', () => {
  it('names her for an open set, to a stylist or an admin only, and audits it', async () => {
    await expect(stylist.addFor(as(plain), setId, 'photo')).rejects.toBeInstanceOf(NotAdmin);
    await expect(stylist.addFor(as(dee), setId, 'link')).rejects.toBeInstanceOf(NotAdmin);
    expect(await stylist.addFor(as(liberty), setId, 'photo')).toBe(dee);
    expect(await stylist.addFor(as(liberty), setId, 'link')).toBe(dee);
    expect(
      await stylist.addFor(as(liberty), '00000000-0000-4000-8000-000000000000', 'photo'),
    ).toBeNull();
    expect(await audits('stylist.wish.photo')).toContainEqual({
      actorId: liberty,
      subjectUserId: dee,
    });
    expect(await audits('stylist.wish.link')).toContainEqual({
      actorId: liberty,
      subjectUserId: dee,
    });
  });

  it('shows a photo only of hers, and only one a piece to find may carry', async () => {
    const wish = await asset(dee, 'wishlist');
    const fromLink = await asset(dee, 'receipt');
    const wardrobe = await asset(dee, 'wardrobe');
    const eves = await asset(eve, 'wishlist');
    expect(await stylist.photo(as(liberty), setId, wish)).toMatchObject({ id: wish, userId: dee });
    expect(await stylist.photo(as(liberty), setId, fromLink)).toMatchObject({ id: fromLink });
    expect(await stylist.photo(as(liberty), setId, wardrobe)).toBeNull();
    // Eve's photo, read through Dee's set; and Dee's, through Eve's.
    expect(await stylist.photo(as(liberty), setId, eves)).toBeNull();
    expect(await stylist.photo(as(liberty), eveSetId, wish)).toBeNull();
    await expect(stylist.photo(as(plain), setId, wish)).rejects.toBeInstanceOf(NotAdmin);
  });

  it('reads back a link only for the set that started it', async () => {
    const mine = await repos.jobs.create(dee, {
      kind: 'link_import',
      input: { url: 'https://shop.test/p/1', as: 'wishlist', stylistSetId: setId },
    });
    // Her own pasted link, and one read for Eve's set.
    const hers = await repos.jobs.create(dee, {
      kind: 'link_import',
      input: { url: 'https://shop.test/p/2', as: 'wishlist' },
    });
    const eves = await repos.jobs.create(eve, {
      kind: 'link_import',
      input: { url: 'https://shop.test/p/3', as: 'wishlist', stylistSetId: eveSetId },
    });
    expect(await stylist.link(as(liberty), setId, mine.job.id)).toEqual({
      userId: dee,
      status: 'queued',
      inboxId: null,
    });
    expect(await stylist.link(as(liberty), setId, hers.job.id)).toBeNull();
    expect(await stylist.link(as(liberty), setId, eves.job.id)).toBeNull();
    expect(await stylist.link(as(liberty), eveSetId, mine.job.id)).toBeNull();

    // Once read, the job names the entry the page became, which she never sees in her Inbox.
    const inboxId = await inboxIntake.fromLink(dee, {
      jobId: mine.job.id,
      retailer: 'Shop',
      subject: 'Loafers',
      item: {
        label: 'Loafers',
        brand: 'Gucci',
        price: 650,
        currency: 'GBP',
        sourceUrl: 'https://shop.test/p/1',
      },
    } as never);
    await db
      .updateTable('generationJobs')
      .set({ status: 'succeeded', output: JSON.stringify({ inboxId }) })
      .where('id', '=', mine.job.id)
      .execute();
    expect(await stylist.link(as(liberty), setId, mine.job.id)).toMatchObject({
      status: 'succeeded',
      inboxId,
    });
    expect(await repos.inbox.list(dee)).toEqual([]);
    expect((await repos.inbox.counts(dee)).inbox).toBe(0);
  });

  it('puts a photo of hers on a piece to find, never another account’s or another kind', async () => {
    const wish = await asset(dee, 'wishlist');
    const wardrobe = await asset(dee, 'wardrobe');
    const eves = await asset(eve, 'wishlist');
    const tote = (stillAssetId: string) => ({
      key: 'p-tote0001',
      name: 'Tote',
      category: 'Bags',
      brand: 'Toteme',
      stillAssetId,
    });
    for (const other of [wardrobe, eves]) {
      await expect(
        stylist.patchLook(as(liberty), lookId, { proposals: [tote(other)] }),
      ).rejects.toBeInstanceOf(NotHerPiece);
    }
    const row = await stylist.patchLook(as(liberty), lookId, {
      name: 'Tote day',
      pieces: [{ pieceId: coat, role: null }],
      proposals: [tote(wish)],
    });
    expect(row?.proposals).toEqual([expect.objectContaining({ stillAssetId: wish })]);

    // Sent, the piece to find lands on her wishlist with that photo.
    const claim = await stylist.claimFrame(as(liberty), lookId);
    if (!claim?.claimed) throw new Error('not claimed');
    const frame = await styling.createGeneratedAsset(dee);
    await stylistFrames.setFrame(dee, lookId, claim.frameKey, frame, 'robes', 'w-r1');
    await stylist.send(as(liberty), setId, [lookId]);
    const wishes = (await repos.wishlist.list(dee, { limit: 10 })).items;
    const filed = await db
      .selectFrom('wishlistItems')
      .select(['label', 'imageAssetId'])
      .where('userId', '=', dee)
      .where('id', '=', wishes.find((w) => w.label === 'Tote')?.id ?? '')
      .executeTakeFirst();
    expect(filed).toEqual({ label: 'Tote', imageAssetId: wish });
  });
});
