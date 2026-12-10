import { frameKey } from '@robes/core/looks';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotAdmin, StylistSetClosed, StylistSetNotReady } from '../../src/errors';
import type { UserId } from '../../src/ids';
import { createRepositories, createSystemRepositories, stylistFrameKey } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

// Send (plan 2026-12-10 §5.5, PR 6): a ready set's three looks land in her Suggested, signed Robes,
// drawn and tagged as the workbench left them, in one transaction, once.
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
async function draw(lookId: string, on: 'cell' | 'robes' = 'robes') {
  const claim = await stylist.claimFrame(as(liberty), lookId);
  if (!claim?.claimed) throw new Error('not claimed');
  const asset = await styling.createGeneratedAsset(dee);
  await stylistFrames.setFrame(
    dee,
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
    await expect(stylist.send(as(plain), setId)).rejects.toBeInstanceOf(NotAdmin);
    await expect(stylist.send(as(dee), setId)).rejects.toBeInstanceOf(NotAdmin);
    expect(await hersNow()).toEqual([]);
  });

  it('names what each look still needs, and writes nothing until all three are ready', async () => {
    const [a, b, c] = lookIds as [string, string, string];
    await stylist.patchLook(as(liberty), a, {
      name: 'Camel, sharpened',
      note: 'Roll the sleeves once.',
      pieces: [
        { pieceId: jeans, role: null },
        { pieceId: coat, role: null },
      ],
      proposals: [{ key: 'p-loafers1', name: 'Loafers', category: 'Shoes', brand: 'Gucci' }],
      tags: ['Work', 'Weekend'],
      seasons: ['autumn', 'winter'],
    });
    await draw(a);
    // Named but undrawn; drawn but unnamed.
    await stylist.patchLook(as(liberty), b, {
      name: 'Easy white',
      pieces: [{ pieceId: tee, role: null }],
    });
    await stylist.patchLook(as(liberty), c, { pieces: [{ pieceId: coat, role: null }] });
    await draw(c, 'cell');

    await expect(stylist.send(as(liberty), setId)).rejects.toEqual(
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
    await expect(stylist.send(as(liberty), setId)).rejects.toEqual(
      new StylistSetNotReady([{ position: 1, reasons: ['picture'] }]),
    );
    await draw(b);

    // A piece she has deleted since, and a rack with none of her pieces, are never sent.
    await db
      .updateTable('wardrobeItems')
      .set({ deletedAt: new Date() })
      .where('id', '=', tee)
      .execute();
    await expect(stylist.send(as(liberty), setId)).rejects.toEqual(
      new StylistSetNotReady([{ position: 1, reasons: ['pieces'] }]),
    );
    await db.updateTable('wardrobeItems').set({ deletedAt: null }).where('id', '=', tee).execute();
    expect(await hersNow()).toEqual([]);
    expect((await stylist.get(as(liberty), setId))?.status).toBe('open');
  });

  it('lands the three looks in her Suggested as Robes’ own, once, and audits it', async () => {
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

    const sent = await stylist.send(as(liberty), setId);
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
        {},
      ),
    );
    // One set record for the three, which the set keeps.
    expect(new Set(looks.map((l) => l.setId)).size).toBe(1);
    const set = await stylist.get(as(liberty), setId);
    expect(set).toMatchObject({ status: 'sent', sentSetId: one?.setId });
    expect(set?.sentAt).toBeInstanceOf(Date);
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
    expect(audit).toEqual([
      { action: 'stylist.send', subjectUserId: dee, subjectId: setId, detail: { looks: sent } },
    ]);

    // Once: a second send, a patch or a drawing of a sent set is refused, and nothing doubles.
    await expect(stylist.send(as(liberty), setId)).rejects.toBeInstanceOf(StylistSetClosed);
    await expect(stylist.patchLook(as(liberty), a, { name: 'Later' })).rejects.toBeInstanceOf(
      StylistSetClosed,
    );
    expect(await hersNow()).toHaveLength(3);
    // Nothing of hers reaches another account.
    expect(await db.selectFrom('looks').select('id').where('userId', '=', eve).execute()).toEqual(
      [],
    );
  });

  it('is not found for a set that does not exist', async () => {
    expect(await stylist.send(as(liberty), '00000000-0000-4000-8000-000000000000')).toBeNull();
  });
});
