import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotAdmin, NotHerPiece, NotHerTag } from '../../src/errors';
import type { UserId } from '../../src/ids';
import { createRepositories } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

// The workbench's staff reads (plan 2026-12-10, PR 4): who can be styled, her style, the bench.
const db = createTestDb();
const repos = createRepositories(db);
const { stylist } = repos;
let liberty: UserId;
let admin: UserId;
let support: UserId;
let dee: UserId;
let eve: UserId;
let fay: UserId;
let gus: UserId;

const as = (id: UserId) => ({ admin: id, ip: '203.0.113.7' });
const yes = (userId: UserId, granted = true) =>
  db
    .insertInto('consents')
    .values({ userId, kind: 'ai_processing', granted, source: 'web' })
    .execute();
const auditsBy = (actor: string) =>
  db
    .selectFrom('auditLog')
    .select(['action', 'subjectUserId', 'subjectTable', 'subjectId', 'detail'])
    .where('actorId', '=', actor)
    .orderBy('createdAt')
    .execute();

beforeAll(async () => {
  liberty = await createTestUser(db, 'Liberty Reads');
  admin = await createTestUser(db, 'Ada Reads');
  support = await createTestUser(db, 'Sam Reads');
  dee = await createTestUser(db, 'Dee Member');
  eve = await createTestUser(db, 'Eve Member');
  fay = await createTestUser(db, 'Fay Member');
  gus = await createTestUser(db, 'Gus Member');
  await db
    .insertInto('adminUsers')
    .values([
      { userId: liberty, role: 'stylist' },
      { userId: admin, role: 'admin' },
      { userId: support, role: 'support' },
    ])
    .execute();
});
afterAll(async () => {
  await deleteTestUsers(db, liberty, admin, support, dee, eve, fay, gus);
  await db.destroy();
});

describe('the styling door', () => {
  it('lets admins and stylists in, and nobody else', async () => {
    expect(await repos.admin.isStylist(liberty)).toBe(true);
    expect(await repos.admin.isStylist(admin)).toBe(true);
    expect(await repos.admin.isStylist(support)).toBe(false);
    expect(await repos.admin.isStylist(dee)).toBe(false);
    expect(await repos.admin.isAdmin(liberty)).toBe(false);
  });

  it('refuses the reads to anyone else, and writes nothing', async () => {
    for (const actor of [support, dee]) {
      await expect(stylist.members(as(actor))).rejects.toBeInstanceOf(NotAdmin);
      await expect(stylist.style(as(actor), dee)).rejects.toBeInstanceOf(NotAdmin);
      await expect(stylist.bench(as(actor), dee)).rejects.toBeInstanceOf(NotAdmin);
      expect(await auditsBy(actor)).toEqual([]);
    }
  });
});

describe('members (§5.1)', () => {
  it('lists members with a piece and a yes, styled before or not, with who holds a set', async () => {
    // Dee: a piece and a yes. Eve: a piece, a yes taken back. Fay: a yes, no piece. Gus: sent to
    // before, still listed (Annie, 15 Dec 2026: styling her goes on after a send).
    await repos.wardrobe.create(dee, { label: 'Navy blazer' });
    await repos.wardrobe.create(eve, { label: 'Grey knit' });
    await repos.wardrobe.create(gus, { label: 'White shirt' });
    await yes(dee);
    await yes(eve);
    await yes(eve, false);
    await yes(fay);
    await yes(gus);
    await db
      .insertInto('looks')
      .values({ userId: dee, name: 'Mirror', source: 'capture' })
      .execute();
    await db
      .insertInto('looks')
      .values({ userId: dee, name: 'Friday', source: 'manual', status: 'saved' })
      .execute();
    await db
      .insertInto('stylistSets')
      .values({ userId: gus, status: 'sent', sentAt: new Date() })
      .execute();
    await stylist.claim(as(liberty), dee);

    const list = await stylist.members(as(admin));
    const ids = list.map((m) => m.id);
    expect(ids).toContain(dee);
    expect(ids).toContain(gus);
    for (const out of [eve, fay]) expect(ids).not.toContain(out);
    expect(list.find((m) => m.id === dee)).toMatchObject({
      pieces: 1,
      looks: 1,
      inspiration: 1,
      twinAssetId: null,
      claimedBy: liberty,
      claimedByName: 'Liberty Reads',
    });
    expect((await auditsBy(admin)).at(-1)).toMatchObject({
      action: 'stylist.members.read',
      subjectUserId: null,
    });
  });
});

describe('her style (§5.3)', () => {
  it('reads her inspiration, her looks by wears, her diary, her verdicts and her DNA', async () => {
    const coat = await repos.wardrobe.create(dee, { label: 'Camel coat' });
    const jeans = await repos.wardrobe.create(dee, { label: 'Straight jeans' });
    const often = await db
      .insertInto('looks')
      .values({ userId: dee, name: 'Coat days', source: 'manual', status: 'saved' })
      .returning('id')
      .executeTakeFirstOrThrow();
    await db
      .insertInto('lookPieces')
      .values([
        { lookId: often.id, userId: dee, wardrobeItemId: coat.id, position: 0 },
        { lookId: often.id, userId: dee, wardrobeItemId: jeans.id, position: 1 },
      ])
      .execute();
    await db
      .insertInto('wears')
      .values([
        { userId: dee, lookId: often.id, wornOn: '2026-12-01', pieceIds: [coat.id, jeans.id] },
        { userId: dee, lookId: often.id, wornOn: '2026-12-05', pieceIds: [jeans.id] },
      ])
      .execute();
    // A suggestion she saved, one she deleted (passed), and one still waiting (not her answer).
    await db
      .insertInto('looks')
      .values([
        { userId: dee, name: 'Kept one', source: 'generated', status: 'saved' },
        {
          userId: dee,
          name: 'Passed one',
          source: 'seed',
          status: 'suggested',
          deletedAt: new Date(),
        },
        { userId: dee, name: 'Waiting', source: 'generated', status: 'suggested' },
      ])
      .execute();
    await db
      .insertInto('styleMemory')
      .values([
        { userId: dee, kind: 'verdict', subject: 'Coat days', verdict: 1 },
        { userId: dee, kind: 'ask', subject: 'No verdict', body: 'Shorter?' },
      ])
      .execute();
    await db
      .insertInto('styleBriefLines')
      .values([
        { userId: dee, list: 'avoids', state: 'kept', text: 'No orange', keptAt: new Date() },
        { userId: dee, list: 'loves', state: 'struck', text: 'Struck line' },
      ])
      .execute();
    // Someone else's diary never reaches hers.
    const evePiece = await repos.wardrobe.create(eve, { label: 'Eve’s skirt' });
    const eveLook = await db
      .insertInto('looks')
      .values({ userId: eve, name: 'Eve’s look', source: 'manual', status: 'saved' })
      .returning('id')
      .executeTakeFirstOrThrow();
    await db
      .insertInto('wears')
      .values({ userId: eve, lookId: eveLook.id, wornOn: '2026-12-06', pieceIds: [evePiece.id] })
      .execute();

    const style = await stylist.style(as(liberty), dee);
    if (!style) throw new Error('no style');
    expect(style.inspiration.map((l) => l.name)).toEqual(['Mirror']);
    expect(style.kept.map((l) => [l.name, l.wears])).toEqual([
      ['Coat days', 2],
      ['Friday', 0],
    ]);
    expect(style.kept[0]).toMatchObject({
      pieces: ['Camel coat', 'Straight jeans'],
      lastWornOn: '2026-12-05',
    });
    expect(style.wears.map((w) => [w.wornOn, w.lookName, w.pieces])).toEqual([
      ['2026-12-05', 'Coat days', ['Straight jeans']],
      ['2026-12-01', 'Coat days', ['Camel coat', 'Straight jeans']],
    ]);
    expect(style.suggestions.map((l) => [l.name, l.verdict]).sort()).toEqual([
      ['Kept one', 'saved'],
      ['Passed one', 'passed'],
    ]);
    expect(style.memory.map((m) => m.subject)).toEqual(['Coat days']);
    expect(style.brief.map((b) => [b.list, b.state, b.text])).toEqual([
      ['avoids', 'kept', 'No orange'],
      ['loves', 'struck', 'Struck line'],
    ]);
    expect(JSON.stringify(style)).not.toContain('Eve’s');
    expect((await auditsBy(liberty)).at(-1)).toMatchObject({
      action: 'stylist.style.read',
      subjectUserId: dee,
    });
    expect(
      await stylist.style(as(liberty), '00000000-0000-4000-8000-000000000000'),
    ).toBeUndefined();
  });
});

describe('her style read from older looks', () => {
  it('lists only the named pieces of a look, never failing on one without a name (11 Dec 2026)', async () => {
    const hal = await createTestUser(db, 'Hal Member');
    try {
      await db
        .insertInto('looks')
        .values({
          userId: hal,
          name: 'Street snap',
          source: 'capture',
          status: 'draft',
          proposals: JSON.stringify([
            { name: 'Striped tee', category: 'Tops' },
            { category: 'Bottoms' },
            { name: '' },
            { name: 7 },
            'loose',
            null,
          ]),
        })
        .execute();
      const style = await stylist.style(as(liberty), hal);
      expect(style?.inspiration.map((l) => l.pieces)).toEqual([['Striped tee']]);
    } finally {
      await deleteTestUsers(db, hal);
    }
  });
});

describe('the bench (§5.2)', () => {
  it('reads the set, its looks and only her wardrobe, audited', async () => {
    const wish = await db
      .insertInto('wishlistItems')
      .values({ userId: dee, label: 'Loafers', brand: 'Aeyde' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const set = await stylist.current(as(liberty), dee);
    if (!set) throw new Error('no set');
    const bench = await stylist.bench(as(liberty), set.id);
    if (!bench) throw new Error('no bench');
    expect(bench.set.id).toBe(set.id);
    expect(bench.looks.map((l) => [l.position, l.frame])).toEqual([
      [0, null],
      [1, null],
      [2, null],
    ]);
    expect(bench.pieces.map((p) => p.label).sort()).toEqual([
      'Camel coat',
      'Navy blazer',
      'Straight jeans',
    ]);
    expect(bench.pieces.find((p) => p.label === 'Straight jeans')?.wears).toBe(2);
    expect(bench.wishlist.map((w) => w.id)).toEqual([wish.id]);
    expect(bench.member).toMatchObject({ id: dee, twinAssetId: null });
    expect(JSON.stringify(bench)).not.toContain('Eve’s');
    expect((await auditsBy(liberty)).at(-1)).toMatchObject({
      action: 'stylist.set.read',
      subjectId: set.id,
    });
    expect(await stylist.bench(as(liberty), '00000000-0000-4000-8000-000000000000')).toBeNull();
  });

  it('puts only her own wishes on a rack', async () => {
    const set = await stylist.current(as(liberty), dee);
    const look = set?.looks[0];
    if (!look) throw new Error('no look');
    const eves = await db
      .insertInto('wishlistItems')
      .values({ userId: eve, label: 'Eve’s bag' })
      .returning('id')
      .executeTakeFirstOrThrow();
    await expect(
      stylist.patchLook(as(liberty), look.id, {
        proposals: [{ key: 'w1', name: 'Bag', category: 'bags', wishlistItemId: eves.id }],
      }),
    ).rejects.toEqual(new NotHerPiece([eves.id]));
    const hers = (await stylist.bench(as(liberty), set?.id ?? ''))?.wishlist[0];
    const row = await stylist.patchLook(as(liberty), look.id, {
      proposals: [{ key: 'w1', name: 'Loafers', category: 'shoes', wishlistItemId: hers?.id }],
    });
    expect(row?.proposals).toEqual([
      { key: 'w1', name: 'Loafers', category: 'shoes', wishlistItemId: hers?.id },
    ]);
  });
});

describe('a Shop search for her (§5.2)', () => {
  it('names the account of an open set only, audited', async () => {
    const set = await stylist.current(as(liberty), dee);
    if (!set) throw new Error('no set');
    expect(await stylist.shopFor(as(liberty), set.id)).toBe(dee);
    expect((await auditsBy(liberty)).at(-1)).toMatchObject({
      action: 'stylist.shop.search',
      subjectUserId: dee,
    });
    await expect(stylist.shopFor(as(support), set.id)).rejects.toBeInstanceOf(NotAdmin);
    expect(await stylist.abandon(as(liberty), set.id)).toBe(true);
    expect(await stylist.shopFor(as(liberty), set.id)).toBeNull();
  });
});

describe('tags (Annie, 10 Dec)', () => {
  it('tags a look only with her own tags, in her spelling, and never adds one to her list', async () => {
    const set = await stylist.claim(as(liberty), dee);
    const look = set?.looks[1];
    if (!look) throw new Error('no look');
    const before = await db.selectFrom('tags').select('label').where('userId', '=', dee).execute();
    expect(before.map((t) => t.label)).toContain('Work');

    await expect(
      stylist.patchLook(as(liberty), look.id, { tags: ['Work', 'Brunch'] }),
    ).rejects.toEqual(new NotHerTag(['Brunch']));
    const row = await stylist.patchLook(as(liberty), look.id, { tags: ['work', 'Weekend'] });
    expect(row?.tags).toEqual(['Work', 'Weekend']);

    // One she deleted is no longer hers to be tagged with.
    await db
      .updateTable('tags')
      .set({ deletedAt: new Date() })
      .where('userId', '=', dee)
      .where('label', '=', 'Travel')
      .execute();
    await expect(stylist.patchLook(as(liberty), look.id, { tags: ['Travel'] })).rejects.toEqual(
      new NotHerTag(['Travel']),
    );
    const after = await db.selectFrom('tags').select('label').where('userId', '=', dee).execute();
    expect(after).toHaveLength(before.length);

    const bench = await stylist.bench(as(liberty), set?.id ?? '');
    expect(bench?.tags.map((t) => t.label)).toContain('Weekend');
    expect(bench?.tags.map((t) => t.label)).not.toContain('Travel');
    expect(bench?.tags.map((t) => t.label)).not.toContain('Brunch');
  });
});
