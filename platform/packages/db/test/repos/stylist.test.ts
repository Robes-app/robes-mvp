import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotAdmin, NotHerPiece, StylistSetClosed, StylistSetSent } from '../../src/errors';
import type { UserId } from '../../src/ids';
import { createRepositories, createSystemRepositories } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

const db = createTestDb();
const repos = createRepositories(db);
const { stylist } = repos;
let liberty: UserId;
let felix: UserId;
let admin: UserId;
let support: UserId;
let plain: UserId;
let ann: UserId;
let bea: UserId;
let cat: UserId;

const as = (id: UserId, ip = '203.0.113.7') => ({ admin: id, ip });
const auditsBy = (actor: string) =>
  db
    .selectFrom('auditLog')
    .select(['action', 'subjectUserId', 'subjectTable', 'subjectId', 'detail'])
    .where('actorId', '=', actor)
    .orderBy('createdAt')
    .execute();

beforeAll(async () => {
  liberty = await createTestUser(db, 'Liberty Stylist');
  felix = await createTestUser(db, 'Felix Stylist');
  admin = await createTestUser(db, 'Ada Admin');
  support = await createTestUser(db, 'Sam Support');
  plain = await createTestUser(db, 'Pat Plain');
  ann = await createTestUser(db, 'Ann Member');
  bea = await createTestUser(db, 'Bea Member');
  cat = await createTestUser(db, 'Cat Member');
  await db
    .insertInto('adminUsers')
    .values([
      { userId: liberty, role: 'stylist' },
      { userId: felix, role: 'stylist' },
      { userId: admin, role: 'admin' },
      { userId: support, role: 'support' },
    ])
    .execute();
});
afterAll(async () => {
  await deleteTestUsers(db, liberty, felix, admin, support, plain, ann, bea, cat);
  await db.destroy();
});

describe('stylist workbench (plan 2026-12-10, SEC-11)', () => {
  it('refuses anyone but a stylist or an admin, and writes nothing', async () => {
    for (const actor of [plain, support, ann]) {
      await expect(stylist.claim(as(actor), ann)).rejects.toBeInstanceOf(NotAdmin);
      await expect(stylist.current(as(actor), ann)).rejects.toBeInstanceOf(NotAdmin);
      await expect(stylist.get(as(actor), ann)).rejects.toBeInstanceOf(NotAdmin);
      await expect(stylist.patchLook(as(actor), ann, { name: 'x' })).rejects.toBeInstanceOf(
        NotAdmin,
      );
      await expect(stylist.abandon(as(actor), ann)).rejects.toBeInstanceOf(NotAdmin);
      expect(await auditsBy(actor)).toEqual([]);
    }
    expect(await db.selectFrom('stylistSets').where('userId', '=', ann).execute()).toEqual([]);
  });

  it('keeps the admin-only reads shut to a stylist', async () => {
    await expect(repos.adminReads.listUsers(as(liberty), { limit: 5 })).rejects.toBeInstanceOf(
      NotAdmin,
    );
    await expect(repos.adminReads.userRecords(as(liberty), ann)).rejects.toBeInstanceOf(NotAdmin);
  });

  it('opens a set of three empty looks on the claim, once, and audits it', async () => {
    const set = await stylist.claim(as(liberty), ann);
    expect(set).toMatchObject({ userId: ann, status: 'open', claimedBy: liberty, sentAt: null });
    expect(set?.looks.map((l) => [l.position, l.name, l.pieces, l.proposals])).toEqual([
      [0, '', [], []],
      [1, '', [], []],
      [2, '', [], []],
    ]);
    // Her own claim again is the same set, and no second claim row in the audit.
    const again = await stylist.claim(as(liberty), ann);
    expect(again?.id).toBe(set?.id);
    expect(
      (await auditsBy(liberty)).filter(
        (a) => a.action === 'stylist.claim' && a.subjectUserId === ann,
      ),
    ).toEqual([expect.objectContaining({ subjectTable: 'stylist_sets', subjectId: set?.id })]);
  });

  it('shares an open set with the whole styling team, and answers null for no account', async () => {
    // Annie, 11 Dec 2026: she opened a set and Liberty, who does the work, could not get in.
    const mine = await stylist.claim(as(liberty), ann);
    const shared = await stylist.claim(as(felix), ann);
    expect(shared?.id).toBe(mine?.id);
    expect(shared?.claimedBy).toBe(liberty);
    expect(await stylist.claim(as(felix), '00000000-0000-4000-8000-000000000000')).toBeNull();
  });

  it('serialises two claims of one account to one set', async () => {
    const [a, b] = await Promise.allSettled([
      stylist.claim(as(admin), cat),
      stylist.claim(as(admin), cat),
    ]);
    expect(a.status === 'fulfilled' && b.status === 'fulfilled').toBe(true);
    const sets = await db
      .selectFrom('stylistSets')
      .select('id')
      .where('userId', '=', cat)
      .execute();
    expect(sets).toHaveLength(1);
  });

  it('puts only her own pieces, still in her wardrobe, on a rack', async () => {
    const coat = await repos.wardrobe.create(ann, { label: 'Camel coat' });
    const jeans = await repos.wardrobe.create(ann, { label: 'Straight jeans' });
    const gone = await repos.wardrobe.create(ann, { label: 'Old boots' });
    await db
      .updateTable('wardrobeItems')
      .set({ deletedAt: new Date() })
      .where('id', '=', gone.id)
      .execute();
    const beas = await repos.wardrobe.create(bea, { label: 'Bea’s scarf' });
    const set = await stylist.current(as(liberty), ann);
    const look = set?.looks[0];
    if (!look) throw new Error('no look');

    await expect(
      stylist.patchLook(as(liberty), look.id, {
        pieces: [
          { pieceId: coat.id, role: 'anchor' },
          { pieceId: beas.id, role: null },
        ],
      }),
    ).rejects.toEqual(new NotHerPiece([beas.id]));
    await expect(
      stylist.patchLook(as(liberty), look.id, { pieces: [{ pieceId: gone.id, role: null }] }),
    ).rejects.toBeInstanceOf(NotHerPiece);

    const row = await stylist.patchLook(as(liberty), look.id, {
      name: '  Camel, sharpened ',
      note: 'For the office, Monday.',
      pieces: [
        { pieceId: coat.id, role: 'anchor' },
        { pieceId: jeans.id, role: 'canvas' },
        { pieceId: coat.id, role: null },
      ],
      proposals: [{ key: 'p1', name: 'Loafers', category: 'shoes', url: null }],
      tags: ['Work', 'Work'],
      seasons: ['autumn', 'winter'],
    });
    expect(row).toMatchObject({
      name: 'Camel, sharpened',
      note: 'For the office, Monday.',
      pieces: [
        { pieceId: coat.id, role: 'anchor' },
        { pieceId: jeans.id, role: 'canvas' },
      ],
      proposals: [{ key: 'p1', name: 'Loafers', category: 'shoes', url: null }],
      tags: ['Work'],
      seasons: ['autumn', 'winter'],
    });
    // The audit says what changed, never her pieces or Liberty's words.
    const last = (await auditsBy(liberty)).at(-1);
    expect(last).toMatchObject({
      action: 'stylist.look.update',
      subjectUserId: ann,
      subjectTable: 'stylist_looks',
      subjectId: look.id,
      detail: { fields: ['name', 'note', 'pieces', 'proposals', 'seasons', 'tags'] },
    });
    expect(JSON.stringify(last)).not.toContain('Camel');
  });

  it('holds the name to a tile’s 22 characters', async () => {
    const set = await stylist.current(as(liberty), ann);
    const look = set?.looks[1];
    if (!look) throw new Error('no look');
    await expect(
      stylist.patchLook(as(liberty), look.id, { name: 'Twenty-three characters' }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('reads a set by id or by account, audited, and null when there is none', async () => {
    const byAccount = await stylist.current(as(admin), ann);
    const byId = await stylist.get(as(admin), byAccount?.id ?? '');
    expect(byId?.looks.map((l) => l.position)).toEqual([0, 1, 2]);
    expect(await stylist.current(as(admin), bea)).toBeNull();
    expect(await stylist.get(as(admin), '00000000-0000-4000-8000-000000000000')).toBeNull();
    expect(
      await stylist.patchLook(as(admin), '00000000-0000-4000-8000-000000000000', {}),
    ).toBeNull();
    const reads = (await auditsBy(admin)).filter((a) => a.action === 'stylist.set.read');
    expect(reads.map((a) => a.subjectUserId)).toEqual([ann, ann]);
  });

  it('stands a set down, closes it to changes, and lets the account be claimed again', async () => {
    const set = await stylist.current(as(liberty), ann);
    if (!set) throw new Error('no set');
    expect(await stylist.abandon(as(liberty), set.id)).toBe(true);
    expect(await stylist.abandon(as(liberty), set.id)).toBe(false);
    await expect(
      stylist.patchLook(as(liberty), set.looks[0]?.id ?? '', { name: 'Late' }),
    ).rejects.toBeInstanceOf(StylistSetClosed);
    expect(await stylist.current(as(liberty), ann)).toBeNull();
    const next = await stylist.claim(as(felix), ann);
    expect(next?.id).not.toBe(set.id);
    expect(next?.claimedBy).toBe(felix);
  });

  it('never opens a second set for an account that has had one (S9)', async () => {
    const set = await stylist.current(as(felix), ann);
    if (!set) throw new Error('no set');
    // Send lands in PR 6; until then, mark it sent as the send will.
    await db
      .updateTable('stylistSets')
      .set({ status: 'sent', sentAt: new Date() })
      .where('id', '=', set.id)
      .execute();
    await expect(stylist.claim(as(liberty), ann)).rejects.toBeInstanceOf(StylistSetSent);
    expect((await stylist.current(as(liberty), ann))?.status).toBe('sent');
    await expect(
      stylist.patchLook(as(liberty), set.looks[0]?.id ?? '', { name: 'After' }),
    ).rejects.toBeInstanceOf(StylistSetClosed);
    expect(await stylist.abandon(as(liberty), set.id)).toBe(false);
  });

  it('puts her sets and looks in her data export, without the stylist, and only hers', async () => {
    const { dataExport } = createSystemRepositories(db);
    const doc = await dataExport.collect(ann);
    expect(doc.stylistSets.map((s) => s.status).sort()).toEqual(['abandoned', 'sent']);
    expect(doc.stylistLooks).toHaveLength(6);
    expect(doc.stylistLooks.map((l) => l.name)).toContain('Camel, sharpened');
    const json = JSON.stringify({ sets: doc.stylistSets, looks: doc.stylistLooks });
    expect(json).not.toContain(liberty);
    expect(json).not.toContain(felix);
    expect((await dataExport.collect(bea)).stylistSets).toEqual([]);
  });

  it('goes with her account', async () => {
    await deleteTestUsers(db, cat);
    expect(await db.selectFrom('stylistSets').where('userId', '=', cat).execute()).toEqual([]);
    expect(await db.selectFrom('stylistLooks').where('userId', '=', cat).execute()).toEqual([]);
  });
});
