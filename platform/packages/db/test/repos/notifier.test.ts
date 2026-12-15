import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { UserId } from '../../src/ids';
import { createRepositories, createSystemRepositories } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

const db = createTestDb();
const repos = createRepositories(db);
const { notifier } = createSystemRepositories(db);
let ann: UserId;

beforeAll(async () => {
  ann = await createTestUser(db);
});
afterAll(async () => {
  await deleteTestUsers(db, ann);
  await db.destroy();
});

describe('notifier state', () => {
  it('leaves trip-placed looks off the planned days while trips are hidden', async () => {
    const office = await repos.looks.create(ann, {
      name: 'Office',
      nameProvisional: false,
      pieces: [],
    });
    const beach = await repos.looks.create(ann, {
      name: 'Beach',
      nameProvisional: false,
      pieces: [],
    });
    await db.updateTable('looks').set({ source: 'travel' }).where('id', '=', beach.id).execute();
    await repos.plan.pin(ann, office.id, ['2026-10-20'], { slot: 'day' });
    await repos.plan.pin(ann, beach.id, ['2026-10-21'], { slot: 'day' });
    const window = { from: '2026-10-19', to: '2026-10-25' };
    const all = await notifier.state([ann], window);
    expect(all.plan.map((p) => p.lookName).sort()).toEqual(['Beach', 'Office']);
    const hidden = await notifier.state([ann], window, { hideTravel: true });
    expect(hidden.plan.map((p) => p.lookName)).toEqual(['Office']);
  });

  it('counts every live piece for the wardrobe box, with when she reached each stage', async () => {
    const kit = await createTestUser(db);
    const start = new Date('2026-12-01T09:00:00Z');
    const ids: string[] = [];
    for (let i = 0; i < 16; i++)
      ids.push((await repos.wardrobe.create(kit, { label: `p${i}` })).id);
    for (const [i, id] of ids.entries()) {
      await db
        .updateTable('wardrobeItems')
        .set({ createdAt: new Date(start.getTime() + i * 3_600_000) })
        .where('id', '=', id)
        .execute();
    }
    // A piece still being read counts; a deleted one does not, and the stages move with it.
    await db
      .updateTable('wardrobeItems')
      .set({ status: 'reading' })
      .where('id', '=', ids[3] ?? '')
      .execute();
    await db
      .updateTable('wardrobeItems')
      .set({ deletedAt: new Date() })
      .where('id', '=', ids[0] ?? '')
      .execute();
    const { pieces } = await notifier.state([kit], { from: '2026-12-01', to: '2026-12-08' });
    expect(pieces).toEqual([
      {
        userId: kit,
        ready: 14,
        owned: 15,
        reachedAt: {
          look: new Date(start.getTime() + 5 * 3_600_000),
          capsule: new Date(start.getTime() + 15 * 3_600_000),
        },
      },
    ]);
    await deleteTestUsers(db, kit);
  });

  it('reads Liberty’s newest set and how many of its looks still wait', async () => {
    const lia = await createTestUser(db);
    const job = await repos.jobs.create(lia, { kind: 'fake', input: {} });
    const setId = await createSystemRepositories(db).styling.createIdea(lia, {
      jobId: job.job.id,
      title: 'Styled by Liberty',
      subtitle: '',
      data: { set: true, source: 'stylist', images: [] },
    });
    for (const [i, status] of (['suggested', 'suggested', 'saved'] as const).entries()) {
      const look = await repos.looks.create(lia, {
        name: `L${i}`,
        nameProvisional: false,
        pieces: [],
      });
      await db
        .updateTable('looks')
        .set({ source: 'stylist', status, setId })
        .where('id', '=', look.id)
        .execute();
    }
    const state = await notifier.state([lia], { from: '2026-12-01', to: '2026-12-08' });
    expect(state.liberty).toEqual([
      { userId: lia, id: setId, sentAt: expect.any(Date), waiting: 2 },
    ]);
    // Never also an idea she started.
    expect(state.ideas).toEqual([]);
    await deleteTestUsers(db, lia);
  });
});
