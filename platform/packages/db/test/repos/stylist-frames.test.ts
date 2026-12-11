import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotAdmin, StylistLookEmpty, StylistSetClosed } from '../../src/errors';
import type { UserId } from '../../src/ids';
import { createRepositories, createSystemRepositories, stylistFrameKey } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

// Drawing a stylist's look on her (plan 2026-12-10, PR 3): the workbench claims a drawing of the
// rack as it stands; the job reads the look and lands its picture only while the rack still wants it.
const db = createTestDb();
const repos = createRepositories(db);
const { stylistFrames, styling } = createSystemRepositories(db);
const { stylist } = repos;
let liberty: UserId;
let plain: UserId;
let dee: UserId;
let eve: UserId;
let coat: string;
let jeans: string;
let lookId: string;
let secondId: string;
let setId: string;

const as = (id: UserId) => ({ admin: id, ip: '203.0.113.7' });
const row = (id: string) =>
  db.selectFrom('stylistLooks').selectAll().where('id', '=', id).executeTakeFirstOrThrow();

beforeAll(async () => {
  liberty = await createTestUser(db, 'Liberty Stylist');
  plain = await createTestUser(db, 'Pat Plain');
  dee = await createTestUser(db, 'Dee Member');
  eve = await createTestUser(db, 'Eve Member');
  await db.insertInto('adminUsers').values({ userId: liberty, role: 'stylist' }).execute();
  coat = (await repos.wardrobe.create(dee, { label: 'Camel coat' })).id;
  jeans = (await repos.wardrobe.create(dee, { label: 'Straight jeans' })).id;
  const set = await stylist.claim(as(liberty), dee);
  if (!set) throw new Error('no set');
  setId = set.id;
  lookId = set.looks[0]?.id ?? '';
  secondId = set.looks[1]?.id ?? '';
  await stylist.patchLook(as(liberty), lookId, {
    name: 'Camel, sharpened',
    pieces: [
      { pieceId: jeans, role: 'canvas' },
      { pieceId: coat, role: 'anchor' },
    ],
    proposals: [{ key: 'p-loafers1', name: 'Loafers', category: 'Shoes', brand: 'Gucci' }],
  });
});
afterAll(async () => {
  await deleteTestUsers(db, liberty, plain, dee, eve);
  await db.destroy();
});

describe('a stylist’s look drawn on her', () => {
  it('refuses anyone but a stylist or an admin', async () => {
    await expect(stylist.claimFrame(as(plain), lookId)).rejects.toBeInstanceOf(NotAdmin);
    await expect(stylist.frameJob(as(plain), lookId, 'k', lookId)).rejects.toBeInstanceOf(NotAdmin);
    await expect(stylist.releaseFrame(as(plain), lookId, 'k')).rejects.toBeInstanceOf(NotAdmin);
    expect((await row(lookId)).renderStatus).toBeNull();
  });

  it('claims a drawing of the rack as it stands, once, and audits it', async () => {
    const key = stylistFrameKey(await row(lookId));
    expect(await stylist.claimFrame(as(liberty), lookId)).toEqual({
      claimed: true,
      userId: dee,
      frameKey: key,
    });
    expect(await row(lookId)).toMatchObject({ renderKey: `frame:${key}`, renderStatus: 'pending' });
    // Asked again before the job is recorded, and after: the same drawing, never a second.
    expect(await stylist.claimFrame(as(liberty), lookId)).toMatchObject({
      claimed: false,
      status: 'pending',
      jobId: null,
    });
    const { job } = await repos.jobs.create(dee, { kind: 'fake', input: {} });
    await stylist.frameJob(as(liberty), lookId, key, job.id);
    expect(await stylist.claimFrame(as(liberty), lookId)).toMatchObject({
      claimed: false,
      status: 'pending',
      jobId: job.id,
    });
    const audits = await db
      .selectFrom('auditLog')
      .select(['action', 'subjectUserId'])
      .where('actorId', '=', liberty)
      .where('action', '=', 'stylist.frame.request')
      .execute();
    expect(audits).toEqual([{ action: 'stylist.frame.request', subjectUserId: dee }]);
  });

  it('reads the look for the job, her pieces in rack order, only for her account', async () => {
    await stylist.patchLook(as(liberty), secondId, {
      pieces: [{ pieceId: coat, role: null }],
    });
    const found = await stylistFrames.look(dee, lookId);
    expect(found?.look).toMatchObject({ name: 'Camel, sharpened', position: 0 });
    expect(found?.pieces.map((p) => [p.label, p.role])).toEqual([
      ['Straight jeans', 'canvas'],
      ['Camel coat', 'anchor'],
    ]);
    expect(found?.aiProcessing).toBe(false);
    expect(await stylistFrames.look(eve, lookId)).toBeUndefined();
  });

  it('drops a piece she has deleted since, and reads her yes to Gemini', async () => {
    const scarf = (await repos.wardrobe.create(dee, { label: 'Silk scarf' })).id;
    await stylist.patchLook(as(liberty), secondId, {
      pieces: [
        { pieceId: coat, role: null },
        { pieceId: scarf, role: null },
      ],
    });
    await db
      .updateTable('wardrobeItems')
      .set({ deletedAt: new Date() })
      .where('id', '=', scarf)
      .execute();
    await repos.consents.record(dee, { ai_processing: true }, 'web');
    const found = await stylistFrames.look(dee, secondId);
    expect(found?.pieces.map((p) => p.label)).toEqual(['Camel coat']);
    expect(found?.aiProcessing).toBe(true);
  });

  it('lands a drawing only while the look still wants that rack', async () => {
    const key = stylistFrameKey(await row(lookId));
    const asset = await styling.createGeneratedAsset(dee);
    expect(await stylistFrames.setFrame(dee, lookId, 'other-key', asset, 'robes', 'w-r1')).toBe(
      false,
    );
    // Another account's look is never written.
    expect(await stylistFrames.setFrame(eve, lookId, key, asset, 'robes', 'w-r1')).toBe(false);
    expect(await stylistFrames.setFrame(dee, lookId, key, asset, 'robes', 'w-r1')).toBe(true);
    expect(await row(lookId)).toMatchObject({
      frameAssetId: asset,
      frameKey: key,
      renderStatus: 'ready',
      stoodOn: 'robes',
      stoodOnCell: 'w-r1',
    });
    // Drawn, and the rack unchanged: nothing to draw again.
    expect(await stylist.claimFrame(as(liberty), lookId)).toMatchObject({
      claimed: false,
      status: 'ready',
    });
  });

  it('never lands a drawing on her twin once she has none', async () => {
    const key = stylistFrameKey(await row(secondId));
    expect((await stylist.claimFrame(as(liberty), secondId))?.claimed).toBe(true);
    const asset = await styling.createGeneratedAsset(dee);
    expect(await stylistFrames.setFrame(dee, secondId, key, asset, 'twin', null)).toBe(false);
    await stylistFrames.failFrame(dee, secondId, key);
    expect((await row(secondId)).renderStatus).toBe('failed');
  });

  it('draws again once the rack moves, and gives a claim back when nothing started', async () => {
    await stylist.patchLook(as(liberty), lookId, { pieces: [{ pieceId: coat, role: 'anchor' }] });
    const claim = await stylist.claimFrame(as(liberty), lookId);
    expect(claim?.claimed).toBe(true);
    // The picture on the row is now of an older rack: stale, not wrong.
    expect((await row(lookId)).frameKey).not.toBe(claim?.frameKey);
    await stylist.releaseFrame(as(liberty), lookId, claim?.frameKey ?? '');
    expect(await row(lookId)).toMatchObject({ renderKey: null, renderStatus: null });
    expect((await stylist.claimFrame(as(liberty), lookId))?.claimed).toBe(true);
  });

  it('frees a claim whose drawing died, after ten minutes', async () => {
    await db
      .updateTable('stylistLooks')
      .set({ renderClaimedAt: new Date(Date.now() - 11 * 60_000) })
      .where('id', '=', lookId)
      .execute();
    expect((await stylist.claimFrame(as(liberty), lookId))?.claimed).toBe(true);
  });

  it('has nothing to draw on an empty rack, and null for no look', async () => {
    const third = (await stylist.current(as(liberty), dee))?.looks[2]?.id ?? '';
    await expect(stylist.claimFrame(as(liberty), third)).rejects.toBeInstanceOf(StylistLookEmpty);
    expect(
      await stylist.claimFrame(as(liberty), '00000000-0000-4000-8000-000000000000'),
    ).toBeNull();
  });

  it('draws nothing for a set that is no longer open', async () => {
    const key = stylistFrameKey(await row(lookId));
    expect(await stylist.abandon(as(liberty), setId)).toBe(true);
    await expect(stylist.claimFrame(as(liberty), lookId)).rejects.toBeInstanceOf(StylistSetClosed);
    expect(await stylistFrames.look(dee, lookId)).toBeUndefined();
    const asset = await styling.createGeneratedAsset(dee);
    expect(await stylistFrames.setFrame(dee, lookId, key, asset, 'robes', 'w-r1')).toBe(false);
  });
});
