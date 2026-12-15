import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { UserId } from '../../src/ids';
import { createRepositories } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

const db = createTestDb();
const { plan, looks, wardrobe } = createRepositories(db);
let ann: UserId;
let bea: UserId;
let lookId: string;
let other: string;

beforeAll(async () => {
  ann = await createTestUser(db);
  bea = await createTestUser(db);
  const coat = (await wardrobe.create(ann, { label: 'Camel coat' })).id;
  lookId = (
    await looks.create(ann, { name: 'Office', nameProvisional: false, pieces: [{ pieceId: coat }] })
  ).id;
  other = (await looks.create(ann, { name: 'Dinner', nameProvisional: false, pieces: [] })).id;
});
afterAll(async () => {
  await deleteTestUsers(db, ann, bea);
  await db.destroy();
});

describe('plan repo', () => {
  it('pins a look to many days once each, as calendar dates, day before evening', async () => {
    const ids = await plan.pin(ann, lookId, ['2026-10-01', '2026-10-02'], { slot: 'day' });
    const again = await plan.pin(ann, lookId, ['2026-10-01'], { slot: 'day' });
    expect(again?.[0]).toBe(ids?.[0]);
    await plan.pin(ann, other, ['2026-10-01'], { slot: 'evening', activity: 'Dinner at Ada' });
    const rows = await plan.range(ann, '2026-10-01', '2026-10-31');
    expect(rows.map((r) => [r.dayDate, r.slot, r.lookId])).toEqual([
      ['2026-10-01', 'day', lookId],
      ['2026-10-01', 'evening', other],
      ['2026-10-02', 'day', lookId],
    ]);
    expect(await plan.range(ann, '2026-10-03', '2026-10-31')).toEqual([]);
  });

  it('keeps plans private and refuses looks she does not own', async () => {
    expect(await plan.pin(bea, lookId, ['2026-10-05'], { slot: 'day' })).toBeUndefined();
    expect(await plan.range(bea, '2026-01-01', '2026-12-31')).toEqual([]);
    const [id] = (await plan.pin(ann, lookId, ['2026-10-06'], { slot: 'day' })) ?? [];
    expect(await plan.get(bea, id ?? '')).toBeUndefined();
    expect(await plan.update(bea, id ?? '', { activity: 'Mine' })).toBeUndefined();
    expect(await plan.remove(bea, id ?? '')).toBe(false);
  });

  it('a wear puts the look on its day, marked worn; taking the wear back takes it off', async () => {
    await plan.nameDay(ann, '2026-12-03', 'Gallery opening');
    await looks.wear(ann, lookId, '2026-12-03');
    await looks.wear(ann, lookId, '2026-12-03');
    const rows = await plan.range(ann, '2026-12-03', '2026-12-03');
    expect(rows.map((r) => [r.lookId, r.slot, r.worn, r.activity])).toEqual([
      [lookId, 'day', true, 'Gallery opening'],
    ]);
    // Already on the day (here in the evening): the wear never adds a second entry.
    await plan.pin(ann, other, ['2026-12-04'], { slot: 'evening' });
    await looks.wear(ann, other, '2026-12-04');
    const evening = await plan.range(ann, '2026-12-04', '2026-12-04');
    expect(evening.map((r) => [r.slot, r.worn])).toEqual([['evening', true]]);
    // A pin with no wear on its date is not worn.
    await plan.pin(ann, other, ['2026-12-05'], { slot: 'day' });
    expect((await plan.range(ann, '2026-12-05', '2026-12-05'))[0]?.worn).toBe(false);
    expect(await looks.unwear(ann, lookId, '2026-12-03')).toBe(true);
    expect(await plan.range(ann, '2026-12-03', '2026-12-03')).toEqual([]);
  });

  it('renames, unpins and undoes; a deleted look leaves the plan', async () => {
    const [id] = (await plan.pin(ann, lookId, ['2026-10-07'], { slot: 'day' })) ?? [];
    expect((await plan.update(ann, id ?? '', { activity: 'Board meeting' }))?.activity).toBe(
      'Board meeting',
    );
    expect(await plan.remove(ann, id ?? '')).toBe(true);
    expect(await plan.range(ann, '2026-10-07', '2026-10-07')).toEqual([]);
    expect(await plan.restore(ann, id ?? '')).toBe(true);
    expect(await plan.range(ann, '2026-10-07', '2026-10-07')).toHaveLength(1);
    await looks.remove(ann, lookId);
    expect(await plan.range(ann, '2026-10-07', '2026-10-07')).toEqual([]);
    await looks.restore(ann, lookId);
  });

  it('names a day with no looks on it, lends the name to looks pinned there, and keeps it hers', async () => {
    await plan.nameDay(ann, '2026-11-02', 'Gallery opening');
    expect(await plan.names(ann, '2026-11-01', '2026-11-30')).toEqual([
      { dayDate: '2026-11-02', name: 'Gallery opening' },
    ]);
    expect(await plan.names(bea, '2026-11-01', '2026-11-30')).toEqual([]);
    await plan.nameDay(bea, '2026-11-02', 'Not hers');
    expect((await plan.names(ann, '2026-11-02', '2026-11-02'))[0]?.name).toBe('Gallery opening');

    const look = (await looks.create(ann, { name: 'Opening', nameProvisional: false, pieces: [] }))
      .id;
    await plan.pin(ann, look, ['2026-11-02'], { slot: 'day' });
    expect((await plan.range(ann, '2026-11-02', '2026-11-02'))[0]?.activity).toBe(
      'Gallery opening',
    );

    await plan.nameDay(ann, '2026-11-02', 'Private view');
    expect((await plan.range(ann, '2026-11-02', '2026-11-02'))[0]?.activity).toBe('Private view');
    await plan.nameDay(ann, '2026-11-02', null);
    expect(await plan.names(ann, '2026-11-01', '2026-11-30')).toEqual([]);
    expect((await plan.range(ann, '2026-11-02', '2026-11-02'))[0]?.activity).toBeNull();
    expect((await plan.names(bea, '2026-11-02', '2026-11-02'))[0]?.name).toBe('Not hers');
  });

  it('orders a day by position, puts a new look last and stars one as the OOTD', async () => {
    const third = (await looks.create(ann, { name: 'Third', nameProvisional: false, pieces: [] }))
      .id;
    const [first] = (await plan.pin(ann, lookId, ['2027-01-10'], { slot: 'day' })) ?? [];
    const [second] = (await plan.pin(ann, other, ['2027-01-10'], { slot: 'day' })) ?? [];
    const [last] = (await plan.pin(ann, third, ['2027-01-10'], { slot: 'evening' })) ?? [];
    const day = () =>
      plan
        .range(ann, '2027-01-10', '2027-01-10')
        .then((rows) => rows.map((r) => [r.id, r.position]));
    expect(await day()).toEqual([
      [first, 0],
      [second, 1],
      [last, 2],
    ]);
    expect(await plan.setOotd(ann, '2027-01-10', last ?? '')).toBe(true);
    expect(await day()).toEqual([
      [last, 0],
      [first, 1],
      [second, 2],
    ]);
    // Not hers, or not on that day: nothing moves.
    expect(await plan.setOotd(bea, '2027-01-10', last ?? '')).toBe(false);
    expect(await plan.setOotd(ann, '2027-01-11', last ?? '')).toBe(false);
    expect(await day()).toEqual([
      [last, 0],
      [first, 1],
      [second, 2],
    ]);
  });

  it('picks a time when none is asked: Day, then Evening, then Day; only she sets Morning', async () => {
    const third = (await looks.create(ann, { name: 'Late', nameProvisional: false, pieces: [] }))
      .id;
    const slots = () =>
      plan.range(ann, '2027-02-01', '2027-02-01').then((rows) => rows.map((r) => r.slot));
    const [first] = (await plan.pin(ann, lookId, ['2027-02-01'], {})) ?? [];
    expect(await slots()).toEqual(['day']);
    await plan.pin(ann, other, ['2027-02-01'], {});
    expect(await slots()).toEqual(['day', 'evening']);
    // The server lists a day in her order (position); the app sorts it by time (dayLooks).
    await plan.pin(ann, third, ['2027-02-01'], {});
    expect(await slots()).toEqual(['day', 'evening', 'day']);
    // A look already on the day stays as it is: the same entry, the same time.
    expect(await plan.pin(ann, lookId, ['2027-02-01'], {})).toEqual([first]);
    expect(await slots()).toEqual(['day', 'evening', 'day']);
    // Her first look set to Evening: the second takes Day.
    const [eve] = (await plan.pin(ann, lookId, ['2027-02-02'], {})) ?? [];
    await plan.update(ann, eve ?? '', { slot: 'evening' });
    await plan.pin(ann, other, ['2027-02-02'], {});
    const day2 = await plan.range(ann, '2027-02-02', '2027-02-02');
    expect(day2.map((r) => [r.lookId, r.slot])).toEqual([
      [lookId, 'evening'],
      [other, 'day'],
    ]);
    // Morning is hers to set, and is kept.
    expect((await plan.update(ann, first ?? '', { slot: 'morning' }))?.slot).toBe('morning');
    expect(await slots()).toContain('morning');
  });

  it('a wear on an empty day files its look as Day, and a second as Evening', async () => {
    await looks.wear(ann, lookId, '2027-04-01');
    await looks.wear(ann, other, '2027-04-01');
    const rows = await plan.range(ann, '2027-04-01', '2027-04-01');
    expect(rows.map((r) => [r.lookId, r.slot, r.worn])).toEqual([
      [lookId, 'day', true],
      [other, 'evening', true],
    ]);
  });

  it('keeps where she is on a day, rounded as a place, hers alone, and clears it', async () => {
    const paris = { city: 'Paris', country: 'France', lat: 48.8566, lon: 2.3522 };
    await plan.setPlace(ann, '2027-02-03', paris);
    await plan.setPlace(ann, '2027-02-03', { ...paris, lat: 48.86, lon: 2.35 });
    await plan.setPlace(bea, '2027-02-03', {
      city: 'Bergen',
      country: null,
      lat: 60.39,
      lon: 5.32,
    });
    expect(await plan.places(ann, '2027-02-01', '2027-02-28')).toEqual([
      { dayDate: '2027-02-03', city: 'Paris', country: 'France', lat: 48.86, lon: 2.35 },
    ]);
    await plan.setPlace(ann, '2027-02-03', null);
    expect(await plan.places(ann, '2027-02-01', '2027-02-28')).toEqual([]);
    expect((await plan.places(bea, '2027-02-01', '2027-02-28'))[0]?.city).toBe('Bergen');
  });

  it('lists the days she logged a wear in a window, once each', async () => {
    await looks.wear(ann, lookId, '2027-03-02');
    await looks.wear(ann, other, '2027-03-02');
    await looks.wear(ann, lookId, '2027-03-05');
    await looks.wear(bea, lookId, '2027-03-03');
    expect(await looks.wornDays(ann, '2027-03-01', '2027-03-07')).toEqual([
      '2027-03-02',
      '2027-03-05',
    ]);
    expect(await looks.wornDays(bea, '2027-03-01', '2027-03-07')).toEqual([]);
  });
});
