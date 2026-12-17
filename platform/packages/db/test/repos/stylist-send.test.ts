import { frameKey } from '@robes/core/looks';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotAdmin, StylistSetClosed, StylistSetFull, StylistSetNotReady } from '../../src/errors';
import type { UserId } from '../../src/ids';
import { createRepositories, createSystemRepositories, stylistFrameKey } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

// Send (plan 2026-12-10 §5.5, PR 6): a ready set's looks land in her Suggested, signed Robes,
// drawn, worn and tagged as the workbench left them, in one transaction, each look once. The set
// stays open for more (Annie, 15 Dec 2026).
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
let tee: string;
let setId: string;
let lookIds: string[] = [];

const as = (id: UserId) => ({ admin: id, ip: '203.0.113.7' });
const row = (id: string) =>
  db.selectFrom('stylistLooks').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
const hersNow = () =>
  db
    .selectFrom('looks')
    .selectAll()
    .where('userId', '=', dee)
    .where('deletedAt', 'is', null)
    .orderBy('createdAt', 'desc')
    .execute();

// Draws a look's rack as it stands, as the job would.
async function draw(lookId: string, on: 'cell' | 'robes' = 'robes', member: UserId = dee) {
  const claim = await stylist.claimFrame(as(liberty), lookId);
  if (!claim?.claimed) throw new Error('not claimed');
  const asset = await styling.createGeneratedAsset(member);
  await stylistFrames.setFrame(
    member,
    lookId,
    claim.frameKey,
    asset,
    on,
    on === 'robes' ? 'w-r1' : 'w-c2',
  );
  return asset;
}

beforeAll(async () => {
  liberty = await createTestUser(db, 'Liberty Stylist');
  plain = await createTestUser(db, 'Pat Plain');
  dee = await createTestUser(db, 'Dee Member');
  eve = await createTestUser(db, 'Eve Member');
  await db.insertInto('adminUsers').values({ userId: liberty, role: 'stylist' }).execute();
  coat = (await repos.wardrobe.create(dee, { label: 'Camel coat' })).id;
  jeans = (await repos.wardrobe.create(dee, { label: 'Straight jeans' })).id;
  tee = (await repos.wardrobe.create(dee, { label: 'White tee' })).id;
  const set = await stylist.claim(as(liberty), dee);
  if (!set) throw new Error('no set');
  setId = set.id;
  lookIds = set.looks.map((l) => l.id);
});
afterAll(async () => {
  await deleteTestUsers(db, liberty, plain, dee, eve);
  await db.destroy();
});

describe('sending a stylist’s set', () => {
  it('refuses anyone but a stylist or an admin, and writes nothing', async () => {
    await expect(stylist.send(as(plain), setId, lookIds)).rejects.toBeInstanceOf(NotAdmin);
    await expect(stylist.send(as(dee), setId, lookIds)).rejects.toBeInstanceOf(NotAdmin);
    expect(await hersNow()).toEqual([]);
  });

  it('names what each ticked look still needs, and writes nothing until all are ready', async () => {
    const [a, b, c] = lookIds as [string, string, string];
    await stylist.patchLook(as(liberty), a, {
      name: 'Camel, sharpened',
      note: 'Roll the sleeves once.',
      pieces: [
        { pieceId: jeans, role: null },
        { pieceId: coat, role: null },
      ],
      proposals: [
        {
          key: 'p-loafers1',
          name: 'Loafers',
          category: 'Shoes',
          brand: 'Gucci',
          note: 'No socks.',
        },
      ],
      tags: ['Work', 'Weekend'],
      seasons: ['autumn', 'winter'],
      // How each piece is worn (Liberty, 15 Dec 2026); a note for a row not on the rack is dropped.
      styling: { [coat]: 'Over the shoulders', 'p-loafers1': 'No socks', [tee]: 'Tucked' },
    });
    expect((await row(a)).styling).toEqual({
      [coat]: 'Over the shoulders',
      'p-loafers1': 'No socks',
    });
    await draw(a);
    // A note changed leaves the drawing stale, as a piece changed does; taking the coat off takes
    // its note with it.
    const drawn = stylistFrameKey(await row(a));
    await stylist.patchLook(as(liberty), a, {
      styling: { [coat]: 'Buttoned', 'p-loafers1': 'No socks' },
    });
    expect(stylistFrameKey(await row(a))).not.toBe(drawn);
    await stylist.patchLook(as(liberty), a, { pieces: [{ pieceId: jeans, role: null }] });
    expect((await row(a)).styling).toEqual({ 'p-loafers1': 'No socks' });
    await stylist.patchLook(as(liberty), a, {
      pieces: [
        { pieceId: jeans, role: null },
        { pieceId: coat, role: null },
      ],
      styling: { [coat]: 'Over the shoulders', 'p-loafers1': 'No socks' },
    });
    expect(stylistFrameKey(await row(a))).toBe(drawn);
    // Named but undrawn; drawn but unnamed.
    await stylist.patchLook(as(liberty), b, {
      name: 'Easy white',
      pieces: [{ pieceId: tee, role: null }],
    });
    await stylist.patchLook(as(liberty), c, { pieces: [{ pieceId: coat, role: null }] });
    await draw(c, 'cell');

    await expect(stylist.send(as(liberty), setId, lookIds)).rejects.toEqual(
      new StylistSetNotReady([
        { position: 1, reasons: ['picture'] },
        { position: 2, reasons: ['name'] },
      ]),
    );
    expect(await hersNow()).toEqual([]);

    // A drawing of an older rack is stale: the look has to be drawn again.
    await draw(b);
    await stylist.patchLook(as(liberty), b, {
      pieces: [
        { pieceId: tee, role: null },
        { pieceId: jeans, role: null },
      ],
    });
    await stylist.patchLook(as(liberty), c, { name: 'Coat on its own' });
    await expect(stylist.send(as(liberty), setId, lookIds)).rejects.toEqual(
      new StylistSetNotReady([{ position: 1, reasons: ['picture'] }]),
    );
    await draw(b);

    // A piece she has deleted since is never sent.
    await db
      .updateTable('wardrobeItems')
      .set({ deletedAt: new Date() })
      .where('id', '=', tee)
      .execute();
    await expect(stylist.send(as(liberty), setId, lookIds)).rejects.toEqual(
      new StylistSetNotReady([{ position: 1, reasons: ['deleted'] }]),
    );
    await db.updateTable('wardrobeItems').set({ deletedAt: null }).where('id', '=', tee).execute();
    expect(await hersNow()).toEqual([]);
    expect((await stylist.get(as(liberty), setId))?.status).toBe('open');
  });

  it('lands the ticked looks in her Suggested as Robes’ own, each once, and audits it', async () => {
    // A tag she deletes before the send stays deleted: the look lands without it.
    await db
      .updateTable('tags')
      .set({ deletedAt: new Date() })
      .where('userId', '=', dee)
      .where('label', '=', 'Weekend')
      .execute();
    const [a, , c] = lookIds as [string, string, string];
    const first = await row(a);
    const third = await row(c);

    const sent = await stylist.send(as(liberty), setId, lookIds);
    expect(sent).toHaveLength(3);
    const looks = await hersNow();
    // Newest first: the first look leads her Lookbook.
    expect(looks.map((l) => l.id)).toEqual(sent);
    expect(looks.map((l) => l.name)).toEqual(['Camel, sharpened', 'Easy white', 'Coat on its own']);
    for (const l of looks) {
      expect(l).toMatchObject({
        status: 'suggested',
        source: 'stylist',
        nameProvisional: false,
        renderStatus: 'ready',
      });
    }
    const [one, , three] = looks;
    expect(one).toMatchObject({
      note: 'Roll the sleeves once.',
      seasons: ['autumn', 'winter'],
      setIndex: 0,
      frameAssetId: first.frameAssetId,
      frameKey: stylistFrameKey(first),
      renderKey: `frame:${stylistFrameKey(first)}`,
      stoodOn: 'robes',
      stoodOnCell: 'w-r1',
      proposals: [{ key: 'p-loafers1', name: 'Loafers', category: 'Shoes', brand: 'Gucci' }],
      // How each piece is worn travels with it, so her redraws keep it.
      styling: { [coat]: 'Over the shoulders', 'p-loafers1': 'No socks' },
    });
    expect(three).toMatchObject({
      frameAssetId: third.frameAssetId,
      stoodOn: 'cell',
      stoodOnCell: 'w-c2',
    });
    // Her picture stands: the frame's key is the key her own look computes from its rack.
    const pieces = await db
      .selectFrom('lookPieces')
      .select(['wardrobeItemId', 'position'])
      .where('lookId', '=', one?.id ?? '')
      .orderBy('position')
      .execute();
    expect(pieces.map((p) => p.wardrobeItemId)).toEqual([jeans, coat]);
    expect(one?.frameKey).toBe(
      frameKey(
        pieces.map((p) => p.wardrobeItemId),
        [{ key: 'p-loafers1', name: 'Loafers', brand: 'Gucci' }],
        { [coat]: 'Over the shoulders', 'p-loafers1': 'No socks' },
      ),
    );
    // One set record for the three, which the set keeps; the set stays open (15 Dec 2026).
    expect(new Set(looks.map((l) => l.setId)).size).toBe(1);
    const set = await stylist.get(as(liberty), setId);
    expect(set).toMatchObject({ status: 'open', sentSetId: one?.setId });
    expect(set?.sentAt).toBeInstanceOf(Date);
    // The record is a suggested-look set, never an idea her Home reads (11 Dec 2026: an unmarked
    // record took a tester's Home down), and it is found as her set.
    expect(await repos.ideas.list(dee, 10)).toEqual([]);
    expect(await repos.ideas.getSet(dee, one?.setId ?? '')).toMatchObject({
      data: expect.objectContaining({ set: true, source: 'stylist' }),
    });
    const tagged = await db
      .selectFrom('tagLooks as tl')
      .innerJoin('tags as t', 't.id', 'tl.tagId')
      .select(['t.label', 'tl.source'])
      .where('tl.lookId', '=', one?.id ?? '')
      .execute();
    expect(tagged).toEqual([{ label: 'Work', source: 'inferred' }]);
    const audit = await db
      .selectFrom('auditLog')
      .select(['action', 'subjectUserId', 'subjectId', 'detail'])
      .where('actorId', '=', liberty)
      .where('action', '=', 'stylist.send')
      .execute();
    // Each workbench look names the look it became.
    expect((await Promise.all(lookIds.map(row))).map((l) => l.sentLookId)).toEqual(sent);
    expect(audit).toEqual([
      { action: 'stylist.send', subjectUserId: dee, subjectId: setId, detail: { looks: sent } },
    ]);

    // Each look once: a second send, a patch or a drawing of a look sent is refused, and nothing
    // doubles.
    await expect(stylist.send(as(liberty), setId, lookIds)).rejects.toBeInstanceOf(
      StylistSetClosed,
    );
    await expect(stylist.patchLook(as(liberty), a, { name: 'Later' })).rejects.toBeInstanceOf(
      StylistSetClosed,
    );
    await expect(stylist.claimFrame(as(liberty), a)).rejects.toBeInstanceOf(StylistSetClosed);
    expect(await hersNow()).toHaveLength(3);
    // Nothing of hers reaches another account.
    expect(await db.selectFrom('looks').select('id').where('userId', '=', eve).execute()).toEqual(
      [],
    );
  });

  it('files a piece to find, with Liberty’s note, to her wishlist as it is sent, once (Annie, 11 Dec)', async () => {
    const loafers = async () =>
      (await repos.wishlist.list(dee, { limit: 10 })).items.filter((w) => w.label === 'Loafers');
    const [wish] = await loafers();
    expect(wish).toMatchObject({ brand: 'Gucci', note: 'No socks.' });
    const look = (await hersNow()).find((l) => Array.isArray(l.proposals) && l.proposals.length);
    if (!look || !wish) throw new Error('nothing sent');
    expect(look.proposals).toEqual([
      expect.objectContaining({ key: 'p-loafers1', wishlisted: true, wishlistItemId: wish.id }),
    ]);
    // Her save never files it twice.
    expect(await repos.looks.save(dee, look.id)).toMatchObject({ status: 'saved' });
    expect(await loafers()).toHaveLength(1);
  });

  it('is not found for a set that does not exist, or a look that is not its own', async () => {
    const nowhere = '00000000-0000-4000-8000-000000000000';
    expect(await stylist.send(as(liberty), nowhere, lookIds)).toBeNull();
    const set = await stylist.claim(as(liberty), eve);
    if (!set) throw new Error('no set');
    // Dee's look, on Eve's set; and no look at all.
    expect(await stylist.send(as(liberty), set.id, [lookIds[0] ?? ''])).toBeNull();
    expect(await stylist.send(as(liberty), set.id, [])).toBeNull();
    expect((await stylist.get(as(liberty), set.id))?.status).toBe('open');
  });

  it('sends only the looks ticked, and the rest later, a look added at a time (Annie, 11 and 15 Dec)', async () => {
    const set = await stylist.current(as(liberty), eve);
    if (!set) throw new Error('no set');
    const [one, two, three] = set.looks.map((l) => l.id) as [string, string, string];
    const skirt = (await repos.wardrobe.create(eve, { label: 'Black skirt' })).id;
    await stylist.patchLook(as(liberty), one, {
      name: 'Skirt, simply',
      pieces: [{ pieceId: skirt, role: null }],
    });
    await draw(one, 'robes', eve);
    // A look of pieces to find alone is sendable (Annie, 11 Dec); an empty rack is not.
    await stylist.patchLook(as(liberty), three, {
      name: 'To find',
      proposals: [{ key: 'p-bag00001', name: 'Tote', category: 'Bags', brand: 'Toteme' }],
    });
    await draw(three, 'robes', eve);
    await stylist.patchLook(as(liberty), three, { proposals: [] });
    await expect(stylist.send(as(liberty), set.id, [three])).rejects.toEqual(
      new StylistSetNotReady([{ position: 2, reasons: ['pieces', 'picture'] }]),
    );
    await stylist.patchLook(as(liberty), three, {
      proposals: [{ key: 'p-bag00001', name: 'Tote', category: 'Bags', brand: 'Toteme' }],
    });
    // Look two half built and look three left: neither ticked, neither checked.
    await stylist.patchLook(as(liberty), two, { name: 'Not yet' });

    const sent = await stylist.send(as(liberty), set.id, [one]);
    expect(sent).toHaveLength(1);
    const hers = await db
      .selectFrom('looks')
      .select(['id', 'name', 'setIndex', 'source', 'status'])
      .where('userId', '=', eve)
      .execute();
    expect(hers).toEqual([
      { id: sent?.[0], name: 'Skirt, simply', setIndex: 0, source: 'stylist', status: 'suggested' },
    ]);
    expect((await row(one)).sentLookId).toBe(sent?.[0]);
    expect((await row(two)).sentLookId).toBeNull();
    expect((await row(three)).sentLookId).toBeNull();
    // The set stays open: what was left follows later, under a set record of its own.
    expect((await stylist.get(as(liberty), set.id))?.status).toBe('open');
    const later = await stylist.send(as(liberty), set.id, [three]);
    expect(later).toHaveLength(1);
    const landed = await db
      .selectFrom('looks')
      .select(['id', 'setId', 'setIndex'])
      .where('id', 'in', [sent?.[0] ?? '', later?.[0] ?? ''])
      .execute();
    expect(new Set(landed.map((l) => l.setId)).size).toBe(2);
    expect(landed.map((l) => l.setIndex)).toEqual([0, 0]);
    expect((await row(two)).sentLookId).toBeNull();

    // Another look, after the last, to thirty at most; a set stood down takes none.
    const added = await stylist.addLook(as(liberty), set.id);
    expect((await row(added ?? '')).position).toBe(3);
    await expect(stylist.addLook(as(plain), set.id)).rejects.toBeInstanceOf(NotAdmin);
    for (let i = 4; i < 30; i++) await stylist.addLook(as(liberty), set.id);
    await expect(stylist.addLook(as(liberty), set.id)).rejects.toBeInstanceOf(StylistSetFull);
    expect(await stylist.abandon(as(liberty), set.id)).toBe(true);
    expect(await stylist.addLook(as(liberty), set.id)).toBeNull();
  });

  it('sends a look of pieces to find alone, a wish of hers landing as hers, never filed twice', async () => {
    const zoe = await createTestUser(db, 'Zoe Member');
    try {
      const wish = await repos.wishlist.create(zoe, { label: 'Silk scarf' } as never);
      const set = await stylist.claim(as(liberty), zoe);
      if (!set) throw new Error('no set');
      const [one] = set.looks.map((l) => l.id) as [string];
      await stylist.patchLook(as(liberty), one, {
        name: 'Finds only',
        proposals: [
          {
            key: 'p-scarf001',
            name: 'Silk scarf',
            category: 'Accessories',
            wishlistItemId: wish.id,
          },
          { key: 'p-bag00001', name: 'Tote', category: 'Bags', brand: 'Toteme' },
        ],
      });
      await draw(one, 'robes', zoe);
      const sent = await stylist.send(as(liberty), set.id, [one]);
      expect(sent).toHaveLength(1);
      const look = await db
        .selectFrom('looks')
        .select(['id', 'proposals'])
        .where('id', '=', sent?.[0] ?? '')
        .executeTakeFirstOrThrow();
      expect(
        await db
          .selectFrom('lookPieces')
          .select('wardrobeItemId')
          .where('lookId', '=', look.id)
          .execute(),
      ).toEqual([]);
      const wishes = (await repos.wishlist.list(zoe, { limit: 10 })).items;
      expect(wishes.map((w) => w.label).sort()).toEqual(['Silk scarf', 'Tote']);
      expect(look.proposals).toEqual([
        expect.objectContaining({ key: 'p-scarf001', wishlisted: true, wishlistItemId: wish.id }),
        expect.objectContaining({ key: 'p-bag00001', wishlisted: true }),
      ]);
    } finally {
      await deleteTestUsers(db, zoe);
    }
  });

  it('keeps a record of each set sent, and what she has done with its looks (Annie, 11 Dec)', async () => {
    await expect(stylist.sentSets(as(plain))).rejects.toBeInstanceOf(NotAdmin);
    const [first, second] = await hersNow();
    if (!first || !second) throw new Error('nothing sent');
    // One saved earlier in this file; one she lets go now.
    await db
      .updateTable('looks')
      .set({ deletedAt: new Date() })
      .where('id', '=', second.id)
      .execute();
    const record = (await stylist.sentSets(as(liberty))).find((r) => r.id === setId);
    expect(record).toMatchObject({
      userId: dee,
      firstName: 'Dee',
      sentByName: 'Liberty Stylist',
      looks: 3,
      saved: 1,
      deleted: 1,
    });
    expect(record?.sentAt).toBeInstanceOf(Date);
    // Revisited, each sent look says where it stands with her.
    const bench = await stylist.bench(as(liberty), setId);
    const her = new Map(bench?.looks.map((l) => [l.sentLookId, l.her]));
    expect(her.get(first.id)).toBe('saved');
    expect(her.get(second.id)).toBe('deleted');
    expect(bench?.looks.filter((l) => l.her === 'suggested')).toHaveLength(1);
  });
});
