import { DEFAULT_PLAN, PLAN_LIMITS } from '@robes/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { QuotaExceeded } from '../../src/errors';
import type { UserId } from '../../src/ids';
import { createRepositories, createSystemRepositories } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

const db = createTestDb();
const repos = createRepositories(db);
const system = createSystemRepositories(db);
let alice: UserId;
let bob: UserId;

beforeAll(async () => {
  alice = await createTestUser(db, 'Alice Smith');
  bob = await createTestUser(db, 'Bob Jones');
});
afterAll(async () => {
  await deleteTestUsers(db, alice, bob);
  await db.destroy();
});

describe('profiles', () => {
  it('reads and updates only the caller and only editable fields', async () => {
    const updated = await repos.profiles.update(alice, {
      firstName: 'Ali',
      // @ts-expect-error onboardedAt is server-owned and not part of ProfilePatch
      onboardedAt: new Date(),
    });
    expect(updated?.firstName).toBe('Ali');
    expect(updated?.onboardedAt).toBeNull();
    expect((await repos.profiles.get(bob))?.firstName).toBe('Bob');
  });

  it('writes a device location to the caller alone, ~1 km of it', async () => {
    await repos.profiles.update(bob, { homeCity: 'Leeds', homeLat: 53.8, homeLon: -1.55 });
    const updated = await repos.profiles.update(alice, {
      homeCity: 'Dublin',
      homeLat: 53.35,
      homeLon: -6.26,
    });
    expect(updated).toMatchObject({ homeCity: 'Dublin', homeLat: '53.350', homeLon: '-6.260' });
    expect(await repos.profiles.get(bob)).toMatchObject({
      homeCity: 'Leeds',
      homeLat: '53.800',
      homeLon: '-1.550',
    });
    // A typed city clears the coordinates (PATCH /me); the city alone then carries the forecast.
    await repos.profiles.update(alice, { homeLat: null, homeLon: null });
    expect(await repos.profiles.get(alice)).toMatchObject({ homeLat: null, homeLon: null });
    expect((await repos.profiles.get(bob))?.homeLat).toBe('53.800');
  });

  it('completes onboarding once', async () => {
    const first = await repos.profiles.completeOnboarding(alice);
    const second = await repos.profiles.completeOnboarding(alice);
    expect(first).toBeInstanceOf(Date);
    expect(second?.getTime()).toBe(first?.getTime());
  });

  it('files her onboarding answers on the first finish only, and to her alone', async () => {
    const at = await repos.profiles.completeOnboarding(bob, {
      genderIdentity: 'non_binary',
      styleArchetypes: ['Utility', 'Minimal'],
      styleBrands: ['Carhartt WIP'],
      colourFamilies: { blacks: 1, pinks: -1 },
    });
    expect(at).toBeInstanceOf(Date);
    expect(await repos.profiles.get(bob)).toMatchObject({
      genderIdentity: 'non_binary',
      styleArchetypes: ['Utility', 'Minimal'],
      styleBrands: ['Carhartt WIP'],
    });
    expect((await repos.styleProfile.get(bob))?.palette).toEqual({
      fam: { blacks: 1, pinks: -1 },
      shade: {},
      print: {},
    });
    // A late retry keeps what she has since changed.
    await repos.profiles.completeOnboarding(bob, { styleArchetypes: ['Classic'] });
    expect((await repos.profiles.get(bob))?.styleArchetypes).toEqual(['Utility', 'Minimal']);
    expect((await repos.profiles.get(alice))?.styleArchetypes).toEqual([]);
    expect(await repos.styleProfile.get(alice)).toBeUndefined();
  });

  it('keeps her place in the eight-step flow, to her alone, without onboarding her', async () => {
    const carol = await createTestUser(db, 'Carol Day');
    try {
      expect(
        await repos.profiles.saveFirstRun(carol, {
          step: 'looks',
          skipped: ['pieces', 'pieces'],
          genderIdentity: 'woman',
          styleArchetypes: ['Minimal'],
          styleBrands: ['COS'],
        }),
      ).toBe(true);
      expect(await repos.profiles.get(carol)).toMatchObject({
        firstRunStep: 'looks',
        firstRunSkipped: ['pieces'],
        genderIdentity: 'woman',
        styleArchetypes: ['Minimal'],
        styleBrands: ['COS'],
        onboardedAt: null,
        firstRunVersion: null,
      });
      // A re-run's answers replace the ones she gave before; a step alone leaves them.
      await repos.profiles.saveFirstRun(carol, { styleArchetypes: ['Classic'] });
      await repos.profiles.saveFirstRun(carol, { step: 'twin' });
      expect(await repos.profiles.get(carol)).toMatchObject({
        firstRunStep: 'twin',
        styleArchetypes: ['Classic'],
        styleBrands: ['COS'],
      });
      expect((await repos.profiles.get(alice))?.firstRunStep).toBeNull();
    } finally {
      await deleteTestUsers(db, carol);
    }
  });

  it('finishes the eight-step flow on an account onboarded before it, once', async () => {
    const dan = await createTestUser(db, 'Dan Lee');
    try {
      const before = await repos.profiles.completeOnboarding(dan);
      await repos.profiles.saveFirstRun(dan, { step: 'outfit' });
      const after = await repos.profiles.completeOnboarding(dan, {}, 2);
      // Her first finish stands; the version is new and her step is cleared.
      expect(after?.getTime()).toBe(before?.getTime());
      expect(await repos.profiles.get(dan)).toMatchObject({
        firstRunVersion: 2,
        firstRunStep: null,
      });
      // An older version never lowers it.
      await repos.profiles.completeOnboarding(dan, {}, 1);
      expect((await repos.profiles.get(dan))?.firstRunVersion).toBe(2);
      expect((await repos.profiles.get(bob))?.firstRunVersion).toBeNull();
    } finally {
      await deleteTestUsers(db, dan);
    }
  });

  it('finishes a new account in the eight-step flow and onboards her', async () => {
    const eve = await createTestUser(db, 'Eve Moss');
    try {
      const at = await repos.profiles.completeOnboarding(eve, {}, 2);
      expect(at).toBeInstanceOf(Date);
      expect((await repos.profiles.get(eve))?.firstRunVersion).toBe(2);
    } finally {
      await deleteTestUsers(db, eve);
    }
  });

  it('refuses a step the flow does not have', async () => {
    await expect(repos.profiles.saveFirstRun(alice, { step: 'colours' })).rejects.toThrow();
    await expect(repos.profiles.saveFirstRun(alice, { skipped: ['name'] })).rejects.toThrow();
  });
});

describe('notification prefs', () => {
  it('merges keys without dropping the others', async () => {
    await repos.profiles.mergeNotificationPrefs(alice, { nudges: true });
    await repos.profiles.mergeNotificationPrefs(alice, { receipts: false });
    expect((await repos.profiles.get(alice))?.notificationPrefs).toEqual({
      nudges: true,
      receipts: false,
    });
    expect((await repos.profiles.get(bob))?.notificationPrefs).toEqual({});
  });
});

describe('deletion', () => {
  it('records one request per user and repeats return the first', async () => {
    expect(await repos.deletion.get(alice)).toBeUndefined();
    const first = await repos.deletion.request(alice);
    const again = await repos.deletion.request(alice);
    expect(first?.status).toBe('requested');
    expect(again?.requestedAt.getTime()).toBe(first?.requestedAt.getTime());
    expect(await repos.deletion.get(bob)).toBeUndefined();
  });
});

describe('consents', () => {
  it('starts unanswered and keeps each user to their own answers', async () => {
    expect(await repos.consents.current(alice)).toEqual({});
    await repos.consents.record(alice, { analytics: true, replay: false }, 'web');
    expect(await repos.consents.current(alice)).toEqual({ analytics: true, replay: false });
    expect(await repos.consents.current(bob)).toEqual({});
  });

  it('appends a row per change and the latest answer wins', async () => {
    await repos.consents.record(bob, { analytics: true }, 'ios');
    await repos.consents.record(bob, { analytics: false }, 'web');
    expect(await repos.consents.current(bob)).toEqual({ analytics: false });
    const rows = await db
      .selectFrom('consents')
      .select(['granted', 'source'])
      .where('userId', '=', bob)
      .orderBy('createdAt')
      .execute();
    expect(rows).toEqual([
      { granted: true, source: 'ios' },
      { granted: false, source: 'web' },
    ]);
    expect((await repos.consents.current(alice)).analytics).toBe(true);
  });
});

describe('admin', () => {
  it('only treats role admin as an admin', async () => {
    expect(await repos.admin.isAdmin(alice)).toBe(false);
  });
});

describe('flags', () => {
  it('reads seeded flags and fails closed on unknown keys', async () => {
    expect(await repos.flags.isEnabled('jobs.fake')).toBe(true);
    // @ts-expect-error unknown flag keys are a type error too
    expect(await repos.flags.isEnabled('does.not.exist')).toBe(false);
  });

  it('reads which notify switches are on: only the welcome, as seeded', async () => {
    const on = await repos.flags.enabledAmong([
      'notify.welcome',
      'notify.looks_ready',
      'notify.five',
    ]);
    expect([...on]).toEqual(['notify.welcome']);
    expect(await repos.flags.enabledAmong([])).toEqual(new Set());
  });
});

describe('jobs', () => {
  it('creates, scopes and cancels per user', async () => {
    const { job } = await repos.jobs.create(alice, { kind: 'fake', input: { n: 1 } });
    expect(job.status).toBe('queued');
    expect(await repos.jobs.getForUser(bob, job.id)).toBeUndefined();
    expect(await repos.jobs.requestCancel(bob, job.id)).toBe(false);
    expect(await repos.jobs.requestCancel(alice, job.id)).toBe(true);
  });

  it('single-flight starts return the job in flight, even when they race', async () => {
    const carol = await createTestUser(db, 'Carol Flight');
    try {
      const start = () =>
        repos.jobs.create(carol, { kind: 'style_brief', input: {}, singleFlight: true });
      const [a, b] = await Promise.all([start(), start()]);
      expect(a.job.id).toBe(b.job.id);
      expect([a.replayed, b.replayed].sort()).toEqual([false, true]);
      expect((await repos.jobs.latest(carol, 'style_brief'))?.id).toBe(a.job.id);
      expect(await repos.jobs.latest(bob, 'style_brief')).toBeUndefined();
      await db
        .updateTable('generationJobs')
        .set({ status: 'failed' })
        .where('id', '=', a.job.id)
        .execute();
      const next = await start();
      expect(next.replayed).toBe(false);
      expect(next.job.id).not.toBe(a.job.id);
    } finally {
      await deleteTestUsers(db, carol);
    }
  });

  it('replays an idempotency key instead of creating twice', async () => {
    const key = crypto.randomUUID();
    const a = await repos.jobs.create(alice, { kind: 'fake', input: {}, idempotencyKey: key });
    const b = await repos.jobs.create(alice, { kind: 'fake', input: {}, idempotencyKey: key });
    expect(b.replayed).toBe(true);
    expect(b.job.id).toBe(a.job.id);
  });

  it('enforces quota atomically with job creation', async () => {
    const quota = { metric: 'generation.text' as const, cost: 60 };
    await repos.jobs.create(bob, { kind: 'fake', input: {}, quota });
    await expect(
      repos.jobs.create(bob, { kind: 'fake', input: {}, quota: { ...quota, cost: 1 } }),
    ).rejects.toBeInstanceOf(QuotaExceeded);
    const jobs = await db
      .selectFrom('generationJobs')
      .select('id')
      .where('userId', '=', bob)
      .execute();
    expect(jobs).toHaveLength(1);
  });

  it('spends no quota when any of several metrics is over its limit', async () => {
    const limits = PLAN_LIMITS[DEFAULT_PLAN];
    const text = { metric: 'generation.text' as const, cost: limits['generation.text'].limit };
    const image = {
      metric: 'generation.image' as const,
      cost: limits['generation.image'].limit + 1,
    };
    await expect(
      repos.jobs.create(alice, { kind: 'fake', input: {}, quota: [text, image] }),
    ).rejects.toBeInstanceOf(QuotaExceeded);
    await expect(
      repos.jobs.create(alice, { kind: 'fake', input: {}, quota: text }),
    ).resolves.toBeDefined();
  });

  it('lists her recent jobs of the given kinds for the tray, and nobody else’s', async () => {
    const { job } = await repos.jobs.create(alice, { kind: 'key_piece', input: {} });
    await repos.jobs.create(alice, { kind: 'fake', input: {} });
    const tray = await repos.jobs.recent(alice, ['key_piece']);
    expect(tray.map((j) => j.id)).toContain(job.id);
    expect(tray.every((j) => j.kind === 'key_piece')).toBe(true);
    expect((await repos.jobs.recent(bob, ['key_piece'])).map((j) => j.id)).not.toContain(job.id);
  });

  it('attaches a fetched link result only to a queued link import', async () => {
    const { job } = await repos.jobs.create(alice, {
      kind: 'link_import',
      input: { url: 'https://x.test/' },
    });
    expect(await system.jobs.attachFetched(job.id, { ok: false, reason: 'scheme' })).toBe(true);
    const row = await repos.jobs.getForUser(alice, job.id);
    expect(row?.input).toEqual({
      url: 'https://x.test/',
      fetched: { ok: false, reason: 'scheme' },
    });
    const fake = await repos.jobs.create(alice, { kind: 'fake', input: {} });
    expect(await system.jobs.attachFetched(fake.job.id, { ok: true })).toBe(false);
  });

  it('claims with a lease, once, and records stages', async () => {
    const { job } = await repos.jobs.create(alice, { kind: 'fake', input: {} });
    const claimed = await system.jobs.claim(job.id, 60);
    expect(claimed?.attempts).toBe(1);
    expect(await system.jobs.claim(job.id, 60)).toBeUndefined();
    await system.jobs.writeStage(job.id, 'text', { text: { title: 'Hi' } });
    await system.jobs.finish(job.id, { status: 'succeeded' });
    const done = await repos.jobs.getForUser(alice, job.id);
    expect(done).toMatchObject({
      status: 'succeeded',
      stage: 'done',
      output: { text: { title: 'Hi' } },
    });
    await system.jobs.finish(job.id, { status: 'failed', error: 'late' });
    expect((await repos.jobs.getForUser(alice, job.id))?.status).toBe('succeeded');
  });

  it('cancels a queued job outright and flags a running one', async () => {
    const queued = await repos.jobs.create(alice, { kind: 'fake', input: {} });
    await repos.jobs.requestCancel(alice, queued.job.id);
    expect(await repos.jobs.getForUser(alice, queued.job.id)).toMatchObject({
      status: 'cancelled',
      stage: 'done',
    });
    expect(await system.jobs.claim(queued.job.id, 60)).toBeUndefined();

    const running = await repos.jobs.create(alice, { kind: 'fake', input: {} });
    await system.jobs.claim(running.job.id, 60);
    await repos.jobs.requestCancel(alice, running.job.id);
    expect((await repos.jobs.getForUser(alice, running.job.id))?.status).toBe('running');
    expect(await system.jobs.isCancelRequested(running.job.id)).toBe(true);
  });

  it('finds undelivered queued jobs and running jobs with expired leases', async () => {
    const fresh = await repos.jobs.create(alice, { kind: 'fake', input: {} });
    const old = await repos.jobs.create(alice, { kind: 'fake', input: {} });
    const dead = await repos.jobs.create(alice, { kind: 'fake', input: {} });
    await db
      .updateTable('generationJobs')
      .set({ createdAt: new Date('2000-01-01T00:00:00Z') })
      .where('id', 'in', [old.job.id, dead.job.id])
      .execute();
    await system.jobs.claim(dead.job.id, 0);
    const stale = await system.jobs.stale(60, 10_000);
    expect(stale).toEqual(expect.arrayContaining([old.job.id, dead.job.id]));
    expect(stale).not.toContain(fresh.job.id);
  });
});

describe('assets', () => {
  it('scopes assets to their owner and marks face photos sensitive', async () => {
    const asset = await repos.assets.createPending(alice, {
      kind: 'headshot',
      contentType: 'image/jpeg',
      bytes: 1000,
    });
    expect(await repos.assets.getForUser(bob, asset.id)).toBeUndefined();
    const row = await db
      .selectFrom('assets')
      .select('sensitive')
      .where('id', '=', asset.id)
      .executeTakeFirst();
    expect(row?.sensitive).toBe(true);
  });

  it('consumes upload quota atomically with the pending row', async () => {
    const quota = {
      metric: 'upload.image' as const,
      cost: PLAN_LIMITS[DEFAULT_PLAN]['upload.image'].limit,
    };
    const pending = { kind: 'wardrobe' as const, contentType: 'image/png', bytes: 10 };
    await repos.assets.createPending(bob, pending, { quota });
    await expect(
      repos.assets.createPending(bob, pending, { quota: { ...quota, cost: 1 } }),
    ).rejects.toBeInstanceOf(QuotaExceeded);
    const rows = await db.selectFrom('assets').select('id').where('userId', '=', bob).execute();
    expect(rows).toHaveLength(1);
  });
});

describe('maintenance', () => {
  it('runs the retention sweep as the app role', async () => {
    await expect(system.maintenance.run()).resolves.toBeUndefined();
  });
});
