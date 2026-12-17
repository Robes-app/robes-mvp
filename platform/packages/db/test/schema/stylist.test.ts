import { describe, expect, it } from 'vitest';
import { expectPgError, insertUsers, inTx, type Query, USER_A, USER_B } from '../pg';

// Stylist first looks (plan 2026-12-10-stylist-first-looks): the workbench's tables, the stylist
// role and the 'stylist' look source.
const SET_A = 'dddddddd-0000-4000-8000-000000000001';
const SET_B = 'dddddddd-0000-4000-8000-000000000002';
const ASSET_B = 'aaaaaaaa-0000-4000-8000-000000000021';

async function setup(q: Query): Promise<void> {
  await insertUsers(q, USER_A, USER_B);
  await q('insert into app.stylist_sets (id, user_id) values ($1, $2), ($3, $4)', [
    SET_A,
    USER_A,
    SET_B,
    USER_B,
  ]);
}

describe('stylist workbench schema', () => {
  it('keeps one open set per account, and a sent set carries when it was sent', () =>
    inTx(async (q) => {
      await setup(q);
      await expectPgError(q, '23505', 'insert into app.stylist_sets (user_id) values ($1)', [
        USER_A,
      ]);
      await q("insert into app.stylist_sets (user_id, status) values ($1, 'abandoned')", [USER_A]);
      await expectPgError(q, '23514', "update app.stylist_sets set status = 'sent' where id = $1", [
        SET_A,
      ]);
      // An open set can carry its last send (Annie, 15 Dec 2026: a set is sent more than once).
      await q('update app.stylist_sets set sent_at = now() where id = $1', [SET_A]);
      await q("update app.stylist_sets set status = 'sent' where id = $1", [SET_A]);
      await expectPgError(q, '23514', "update app.stylist_sets set status = 'gone' where id = $1", [
        SET_B,
      ]);
    }));

  it('holds a look to its account’s set, thirty places and a tile’s name', () =>
    inTx(async (q) => {
      await setup(q);
      await q('insert into app.stylist_looks (set_id, user_id, position) values ($1, $2, 0)', [
        SET_A,
        USER_A,
      ]);
      // A look on another account's set.
      await expectPgError(
        q,
        '23503',
        'insert into app.stylist_looks (set_id, user_id, position) values ($1, $2, 1)',
        [SET_B, USER_A],
      );
      await expectPgError(
        q,
        '23505',
        'insert into app.stylist_looks (set_id, user_id, position) values ($1, $2, 0)',
        [SET_A, USER_A],
      );
      await expectPgError(
        q,
        '23514',
        'insert into app.stylist_looks (set_id, user_id, position) values ($1, $2, 30)',
        [SET_A, USER_A],
      );
      // More looks after a send (Annie, 15 Dec 2026).
      await q('insert into app.stylist_looks (set_id, user_id, position) values ($1, $2, 29)', [
        SET_A,
        USER_A,
      ]);
      // How a piece is worn is a map, as a look's styling is.
      await expectPgError(
        q,
        '23514',
        "update app.stylist_looks set styling = '[]' where set_id = $1",
        [SET_A],
      );
      await expectPgError(
        q,
        '23514',
        "update app.stylist_looks set name = 'Twenty-three characters' where set_id = $1",
        [SET_A],
      );
      await expectPgError(
        q,
        '23514',
        `update app.stylist_looks set pieces = '{"a": 1}' where set_id = $1`,
        [SET_A],
      );
      await expectPgError(
        q,
        '23514',
        "update app.stylist_looks set tags = array['Work', 'Weekend', 'Evening'] where set_id = $1",
        [SET_A],
      );
      await expectPgError(
        q,
        '23514',
        "update app.stylist_looks set seasons = array['monsoon'] where set_id = $1",
        [SET_A],
      );
    }));

  it('draws a look only on a picture of its own account', () =>
    inTx(async (q) => {
      await setup(q);
      await q('insert into app.stylist_looks (set_id, user_id, position) values ($1, $2, 0)', [
        SET_A,
        USER_A,
      ]);
      await q(
        "insert into app.assets (id, user_id, kind, status) values ($1, $2, 'generated', 'ready')",
        [ASSET_B, USER_B],
      );
      await expectPgError(
        q,
        '23503',
        'update app.stylist_looks set frame_asset_id = $1 where set_id = $2',
        [ASSET_B, SET_A],
      );
    }));

  it('names only a look of its own account as the one it was sent as', () =>
    inTx(async (q) => {
      await setup(q);
      await q('insert into app.stylist_looks (set_id, user_id, position) values ($1, $2, 0)', [
        SET_A,
        USER_A,
      ]);
      const [hers] = await q<{ id: string }>(
        "insert into app.looks (user_id, name, source, status) values ($1, 'Mine', 'stylist', 'suggested') returning id",
        [USER_A],
      );
      const [other] = await q<{ id: string }>(
        "insert into app.looks (user_id, name, source, status) values ($1, 'Not mine', 'stylist', 'suggested') returning id",
        [USER_B],
      );
      await expectPgError(
        q,
        '23503',
        'update app.stylist_looks set sent_look_id = $1 where set_id = $2',
        [other?.id, SET_A],
      );
      await q('update app.stylist_looks set sent_look_id = $1 where set_id = $2', [
        hers?.id,
        SET_A,
      ]);
      // Her deleting the look leaves the workbench row, without the link.
      await q('delete from app.looks where id = $1', [hers?.id]);
      const [row] = await q<{ sent_look_id: string | null }>(
        'select sent_look_id from app.stylist_looks where set_id = $1',
        [SET_A],
      );
      expect(row?.sent_look_id).toBeNull();
    }));

  it('records what a drawing stands on as looks do, and a bounded render key', () =>
    inTx(async (q) => {
      await setup(q);
      await q('insert into app.stylist_looks (set_id, user_id, position) values ($1, $2, 0)', [
        SET_A,
        USER_A,
      ]);
      await q(
        "update app.stylist_looks set stood_on = 'robes', stood_on_cell = 'w-r1' where set_id = $1",
        [SET_A],
      );
      await expectPgError(
        q,
        '23514',
        "update app.stylist_looks set stood_on = 'mannequin' where set_id = $1",
        [SET_A],
      );
      await expectPgError(
        q,
        '23514',
        "update app.stylist_looks set render_key = repeat('k', 401) where set_id = $1",
        [SET_A],
      );
    }));

  it('goes with the account', () =>
    inTx(async (q) => {
      await setup(q);
      await q('insert into app.stylist_looks (set_id, user_id, position) values ($1, $2, 0)', [
        SET_A,
        USER_A,
      ]);
      await q('delete from app.users where id = $1', [USER_A]);
      const left = await q('select 1 from app.stylist_looks where user_id = $1', [USER_A]);
      if (left.length) throw new Error('stylist looks outlived the account');
    }));

  it('takes the stylist role and the stylist look source, and nothing new besides', () =>
    inTx(async (q) => {
      await insertUsers(q, USER_A, USER_B);
      await q("insert into app.admin_users (user_id, role) values ($1, 'stylist')", [USER_A]);
      await expectPgError(
        q,
        '23514',
        "insert into app.admin_users (user_id, role) values ($1, 'stylists')",
        [USER_B],
      );
      await q(
        "insert into app.looks (user_id, name, source, status) values ($1, 'A', 'stylist', 'suggested')",
        [USER_A],
      );
      await expectPgError(
        q,
        '23514',
        "insert into app.looks (user_id, name, source) values ($1, 'B', 'liberty')",
        [USER_A],
      );
    }));
});
