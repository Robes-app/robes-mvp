import { createRepositories, createSystemRepositories, type UserId } from '@robes/db';
import { createTestDb, createTestUser, deleteTestUsers } from '@robes/db/testing';
import { verifyClick, verifyUnsub } from '@robes/emails';
import { createMemoryMailer, type Email } from '@robes/mailer';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { JobLogger } from '../src/logger';
import { createMemoryPushSender, type PushSender } from '../src/notify/push';
import { NOTIFY_KINDS, notifyTick } from '../src/notify/tick';

const db = createTestDb();
const repos = createRepositories(db);
const system = createSystemRepositories(db);
const logger: JobLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const SECRET = 'test-unsub-secret';
const DAY_MS = 86_400_000;
let ann: UserId;
let bea: UserId;
let annEmail: string;

async function withIdea(user: UserId): Promise<string> {
  const job = await repos.jobs.create(user, { kind: 'fake', input: {} });
  // As style-a-piece writes them now: the hero ready, the other two deferred until asked for.
  const frames = [0, 1, 2].map((idx) => ({
    idx,
    assetId: null,
    status: idx === 0 ? 'ready' : 'deferred',
  }));
  return system.styling.createIdea(user, {
    jobId: job.job.id,
    title: 'camel coat',
    subtitle: '',
    data: { images: frames },
  });
}

// Late morning in Dublin today: inside the sequence's 08:00–20:00 whenever the suite runs.
const real = new Date();
const NOW = new Date(Date.UTC(real.getUTCFullYear(), real.getUTCMonth(), real.getUTCDate(), 11));

const tick = (
  mailer = createMemoryMailer(),
  extra: Pick<Parameters<typeof notifyTick>[0], 'replyTo' | 'kindsOn'> = {},
) =>
  notifyTick(
    {
      notifier: system.notifier,
      mailer,
      appUrl: 'https://app.test',
      unsubSecret: SECRET,
      logger,
      ...extra,
    },
    NOW,
  ).then((out) => ({ out, mailer }));

const to = (sent: Email[], email: string) => sent.filter((m) => m.to === email);
// Everyone on the trial gets Annie's welcome once; these accounts had theirs long ago.
const welcomed = async (userId: string) => {
  await system.notifier.claim(userId, 'welcome', 'welcome');
  await db
    .updateTable('notifications')
    .set({ sentAt: new Date(NOW.getTime() - 60 * 86_400_000) })
    .where('userId', '=', userId)
    .where('kind', '=', 'welcome')
    .execute();
};

beforeAll(async () => {
  ann = await createTestUser(db, 'Niall Notify');
  bea = await createTestUser(db, 'Bea Notify');
  for (const u of [ann, bea]) {
    await repos.profiles.completeOnboarding(u);
    await welcomed(u);
  }
  annEmail = `${ann}@test.dev`;
  await db
    .insertInto('emailSuppressions')
    .values({ email: `${bea}@test.dev`, reason: 'bounce' })
    .execute();
});
afterAll(async () => {
  await db.deleteFrom('emailSuppressions').where('email', '=', `${bea}@test.dev`).execute();
  await deleteTestUsers(db, ann, bea);
  await db.destroy();
});

describe('notify tick (legacy notify.js sequence)', () => {
  it('the ledger takes every kind the tick can plan, on both channels', async () => {
    const kim = await createTestUser(db, 'Kim Notify');
    for (const kind of NOTIFY_KINDS) {
      expect(await system.notifier.claim(kim, kind, 'r'), kind).toBe(true);
      expect(await system.notifier.claim(kim, kind, 'r', 'push'), kind).toBe(true);
    }
    await deleteTestUsers(db, kim);
  });

  it('mails looks_ready once, with a working one-click unsubscribe', async () => {
    const ideaId = await withIdea(ann);
    const first = await tick();
    const [mail] = to(first.mailer.sent, annEmail);
    expect(mail?.subject).toBe('Your three looks are ready.');
    expect(mail?.text).toContain('Camel coat, worn three ways.');
    expect(mail?.text).toContain(`https://app.test/looks/ideas/${ideaId}?from=email`);
    expect(mail?.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    const oneClick = new URL(mail?.headers?.['List-Unsubscribe']?.slice(1, -1) ?? '');
    const token = decodeURIComponent(oneClick.pathname.split('/').at(-1) ?? '');
    expect(verifyUnsub(SECRET, token)).toEqual({ userId: ann, pref: 'looksReady' });

    const again = await tick();
    expect(to(again.mailer.sent, annEmail)).toEqual([]);
  });

  it('never mails a suppressed address', async () => {
    await withIdea(bea);
    const { mailer } = await tick();
    expect(to(mailer.sent, `${bea}@test.dev`)).toEqual([]);
  });

  it('gives the claim back when sending fails, so the next tick retries', async () => {
    const other = await createTestUser(db, 'Cat Notify');
    await repos.profiles.completeOnboarding(other);
    await welcomed(other);
    await withIdea(other);
    const failing = {
      send: vi.fn(async (m: Email) => {
        if (m.to === `${other}@test.dev`) throw new Error('smtp down');
      }),
    };
    await notifyTick(
      {
        notifier: system.notifier,
        mailer: failing,
        appUrl: 'https://app.test',
        unsubSecret: SECRET,
        logger,
      },
      NOW,
    );
    const { mailer } = await tick();
    expect(to(mailer.sent, `${other}@test.dev`)).toHaveLength(1);
    await deleteTestUsers(db, other);
  });

  it('pushes looks_ready to her devices instead of mailing it, once, and drops dead devices', async () => {
    const dan = await createTestUser(db, 'Dan Notify');
    await repos.profiles.completeOnboarding(dan);
    await welcomed(dan);
    const live = `ExponentPushToken[${crypto.randomUUID()}]`;
    const dead = `ExponentPushToken[${crypto.randomUUID()}]`;
    for (const expoToken of [live, dead]) {
      await repos.pushTokens.register(dan, { expoToken, platform: 'ios' });
    }
    const ideaId = await withIdea(dan);
    const memory = createMemoryPushSender();
    const sender: PushSender = {
      async send(messages) {
        await memory.send(messages);
        return { deadTokens: [dead] };
      },
    };
    const mailer = createMemoryMailer();
    const run = () =>
      notifyTick(
        {
          notifier: system.notifier,
          mailer,
          appUrl: 'https://app.test',
          unsubSecret: SECRET,
          logger,
          push: { sender, tokens: system.pushDelivery },
        },
        NOW,
      );
    await run();
    // A kind that moved to push stops sending as email once she has push on (7-day brief).
    expect(to(mailer.sent, `${dan}@test.dev`)).toEqual([]);
    const mine = memory.sent.filter((m) => m.to === live || m.to === dead);
    expect(mine.map((m) => m.to).sort()).toEqual([live, dead].sort());
    expect(mine[0]).toMatchObject({
      title: 'Your three looks are ready.',
      data: { url: `robes://looks/ideas/${ideaId}` },
    });
    expect((await repos.pushTokens.active(dan)).map((t) => t.expoToken)).toEqual([live]);

    const before = memory.sent.length;
    await run();
    expect(memory.sent.slice(before).filter((m) => m.to === live)).toEqual([]);
    await deleteTestUsers(db, dan);
  });

  it('welcome: on her first day, whatever her preferences, with the six steps and their videos; once', async () => {
    const wren = await createTestUser(db, 'Wren Notify');
    await repos.profiles.completeOnboarding(wren);
    await db
      .updateTable('users')
      .set({ createdAt: new Date(NOW.getTime() - 3_600_000) })
      .where('id', '=', wren)
      .execute();
    const { mailer } = await tick(undefined, { replyTo: 'annie@byrobes.com' });
    const [mail] = to(mailer.sent, `${wren}@test.dev`);
    expect(mail?.subject).toBe('Welcome to the Robes trial');
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(mail?.html).toContain(`src="https://www.byrobes.com/videos/trial/try-${n}.jpg"`);
    }
    // Every link goes through the click redirect, signed for her, this email and one page.
    const clicks = [...(mail?.text ?? '').matchAll(/https:\/\/app\.test\/l\/(\S+)/g)].map((m) =>
      verifyClick(SECRET, decodeURIComponent(m[1] ?? '')),
    );
    expect(clicks.map((c) => c?.url)).toEqual([
      ...[1, 2, 3, 4, 5, 6].map((n) => `https://www.byrobes.com/videos/trial/try-${n}.mp4`),
      'https://www.byrobes.com/trial',
    ]);
    expect(clicks.every((c) => c?.userId === wren && c.kind === 'welcome')).toBe(true);
    expect(mail?.text).toContain('Start here · Step 1: Choose who Robes styles');
    expect(mail?.text).toContain('6. Plan what’s coming up');
    expect(mail?.text).toContain('Go to the trial page: https://app.test/l/');
    expect(mail?.text).toContain('\nAnnie\n');
    expect(mail?.text).toContain('You’re getting this because you joined the Robes trial.');
    expect(mail?.text).toContain('Welcome to the trial.');
    expect(mail?.text).toContain('Just reply to this email. I read every one.');
    expect(mail?.text).not.toContain('Reply to this email — it reaches Annie');
    expect(mail?.replyTo).toBe('annie@byrobes.com');
    const oneClick = new URL(mail?.headers?.['List-Unsubscribe']?.slice(1, -1) ?? '');
    const token = decodeURIComponent(oneClick.pathname.split('/').at(-1) ?? '');
    expect(verifyUnsub(SECRET, token)).toEqual({ userId: wren, pref: 'nudges' });
    expect(to((await tick()).mailer.sent, `${wren}@test.dev`)).toEqual([]);
    await deleteTestUsers(db, wren);
  });

  it('a kind switched off in Admin › Flags is never sent and never claimed; the welcome still goes', async () => {
    const kit = await createTestUser(db, 'Kit Notify');
    await repos.profiles.completeOnboarding(kit);
    await db
      .updateTable('users')
      .set({ createdAt: new Date(NOW.getTime() - 3_600_000) })
      .where('id', '=', kit)
      .execute();
    const ideaUser = await createTestUser(db, 'Lou Notify');
    await repos.profiles.completeOnboarding(ideaUser);
    await welcomed(ideaUser);
    await withIdea(ideaUser as UserId);
    const asked: string[][] = [];
    const onlyWelcome = async (kinds: readonly string[]) => {
      asked.push([...kinds]);
      return new Set(kinds.filter((k) => k === 'welcome'));
    };
    const { mailer } = await tick(undefined, { kindsOn: onlyWelcome });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toEqual(
      expect.arrayContaining(['welcome', 'looks_ready', 'morning', 'wore_it']),
    );
    expect(to(mailer.sent, `${kit}@test.dev`).map((m) => m.subject)).toEqual([
      'Welcome to the Robes trial',
    ]);
    expect(to(mailer.sent, `${ideaUser}@test.dev`)).toEqual([]);
    const ledger = await db
      .selectFrom('notifications')
      .select('kind')
      .where('userId', '=', ideaUser)
      .where('kind', '=', 'looks_ready')
      .execute();
    expect(ledger).toEqual([]);
    // Switched on later, it goes as before.
    const on = await tick();
    expect(to(on.mailer.sent, `${ideaUser}@test.dev`).map((m) => m.subject)).toHaveLength(1);
    await deleteTestUsers(db, kit, ideaUser);
  });

  it('welcome: everyone already on the trial gets it once, unless she stopped the nudges', async () => {
    const ivy = await createTestUser(db, 'Ivy Notify');
    const jo = await createTestUser(db, 'Jo Notify');
    const month = new Date(NOW.getTime() - 30 * 86_400_000);
    for (const u of [ivy, jo]) {
      await repos.profiles.completeOnboarding(u);
      await db.updateTable('users').set({ createdAt: month }).where('id', '=', u).execute();
    }
    await repos.profiles.mergeNotificationPrefs(jo, { nudges: false });
    const { mailer } = await tick();
    expect(to(mailer.sent, `${ivy}@test.dev`).map((m) => m.subject)).toEqual([
      'Welcome to the Robes trial',
    ]);
    expect(to(mailer.sent, `${jo}@test.dev`)).toEqual([]);
    const again = await tick();
    expect(to(again.mailer.sent, `${ivy}@test.dev`)).toEqual([]);
    await deleteTestUsers(db, ivy, jo);
  });

  it('first_piece: four hours in with nothing filed, once, replies reaching Annie', async () => {
    const eve = await createTestUser(db, 'Eve Notify');
    await repos.profiles.completeOnboarding(eve);
    await repos.profiles.mergeNotificationPrefs(eve, { nudges: true });
    const joined = new Date(NOW.getTime() - 5 * 3_600_000);
    await db.updateTable('users').set({ createdAt: joined }).where('id', '=', eve).execute();
    // Her welcome went the day before (a once-ever kind: the date doesn't matter).
    await system.notifier.claim(eve, 'welcome', 'welcome');
    await db
      .updateTable('notifications')
      .set({ sentAt: new Date(NOW.getTime() - 26 * 3_600_000) })
      .where('userId', '=', eve)
      .execute();
    const { mailer } = await tick(undefined, { replyTo: 'annie@byrobes.com' });
    const [mail] = to(mailer.sent, `${eve}@test.dev`);
    expect(mail?.subject).toBe('One piece is enough.');
    const oneClick = new URL(mail?.headers?.['List-Unsubscribe']?.slice(1, -1) ?? '');
    const token = decodeURIComponent(oneClick.pathname.split('/').at(-1) ?? '');
    expect(verifyUnsub(SECRET, token)).toEqual({ userId: eve, pref: 'nudges' });
    expect(mail?.text).toContain('https://app.test/wardrobe/add?from=email');
    expect(mail?.replyTo).toBe('annie@byrobes.com');
    expect(mail?.text).toContain('Reply to this email — it reaches Annie');
    expect(to((await tick()).mailer.sent, `${eve}@test.dev`)).toEqual([]);
    // A piece filed means nothing to ask for.
    const fay = await createTestUser(db, 'Fay Notify');
    await repos.profiles.completeOnboarding(fay);
    await db.updateTable('users').set({ createdAt: joined }).where('id', '=', fay).execute();
    await system.notifier.claim(fay, 'welcome', 'welcome');
    await db
      .updateTable('notifications')
      .set({ sentAt: new Date(NOW.getTime() - 26 * 3_600_000) })
      .where('userId', '=', fay)
      .execute();
    await repos.wardrobe.create(fay, { label: 'Camel coat' });
    expect(to((await tick()).mailer.sent, `${fay}@test.dev`)).toEqual([]);
    await deleteTestUsers(db, eve, fay);
  });

  it('week_one on day six: her week on paper, by the first tier she has not reached', async () => {
    const gil = await createTestUser(db, 'Gil Notify');
    await repos.profiles.completeOnboarding(gil);
    await welcomed(gil);
    await repos.profiles.mergeNotificationPrefs(gil, { nudges: true });
    const joined = new Date(NOW.getTime() - (6 * 24 + 1) * 3_600_000);
    await db.updateTable('users').set({ createdAt: joined }).where('id', '=', gil).execute();
    for (const label of ['Camel coat', 'Cream knit']) await repos.wardrobe.create(gil, { label });
    // week_empty went on day five.
    await system.notifier.claim(gil, 'week_empty', 'w');
    await db
      .updateTable('notifications')
      .set({ sentAt: new Date(NOW.getTime() - 26 * 3_600_000) })
      .where('userId', '=', gil)
      .execute();
    const { mailer } = await tick();
    const [mail] = to(mailer.sent, `${gil}@test.dev`);
    expect(mail?.subject).toBe('Your week, on paper.');
    expect(mail?.text).toContain('Two pieces filed. No looks kept.');
    expect(mail?.text).toContain('Three more pieces and Robes builds from yours alone.');
    expect(mail?.text).toContain('https://app.test/wardrobe/add?from=email');
    await deleteTestUsers(db, gil);
  });

  it('a once-ever kind sent long ago never burns the day: the next message goes', async () => {
    const hal = await createTestUser(db, 'Hal Notify');
    await repos.profiles.completeOnboarding(hal);
    await welcomed(hal);
    await repos.profiles.mergeNotificationPrefs(hal, { nudges: true });
    await db
      .updateTable('users')
      .set({ createdAt: new Date(NOW.getTime() - 90 * DAY_MS) })
      .where('id', '=', hal)
      .execute();
    // Her welcome went two months ago (outside the 30-day window); a saved look now waits for a
    // model.
    const coat = (await repos.wardrobe.create(hal, { label: 'Camel coat' })).id;
    await repos.looks.create(hal, {
      name: 'Office',
      nameProvisional: false,
      pieces: [{ pieceId: coat }],
    });
    const [mail] = to((await tick()).mailer.sent, `${hal}@test.dev`);
    expect(mail?.subject).toBe('She’d wear it.');
    await deleteTestUsers(db, hal);
  });

  describe('the wardrobe box and Liberty (Annie, 15 Dec 2026)', () => {
    const onPush = async (user: UserId) => {
      const token = `ExponentPushToken[${crypto.randomUUID()}]`;
      await repos.pushTokens.register(user, { expoToken: token, platform: 'ios' });
      return token;
    };
    const run = (mailer = createMemoryMailer(), memory = createMemoryPushSender()) =>
      notifyTick(
        {
          notifier: system.notifier,
          mailer,
          appUrl: 'https://app.test',
          unsubSecret: SECRET,
          replyTo: 'annie@test.dev',
          logger,
          push: { sender: memory, tokens: system.pushDelivery },
        },
        NOW,
      ).then(() => ({ mailer, memory }));

    it('pushes the first stage a day after her fifth piece, opening the composer; once', async () => {
      const ivy = await createTestUser(db, 'Ivy Notify');
      await repos.profiles.completeOnboarding(ivy);
      await welcomed(ivy);
      await repos.profiles.mergeNotificationPrefs(ivy, { nudges: true });
      const token = await onPush(ivy);
      for (const label of ['a', 'b', 'c', 'd', 'e']) await repos.wardrobe.create(ivy, { label });
      await db
        .updateTable('wardrobeItems')
        .set({ createdAt: new Date(NOW.getTime() - 2 * DAY_MS) })
        .where('userId', '=', ivy)
        .execute();
      const first = await run();
      expect(to(first.mailer.sent, `${ivy}@test.dev`)).toEqual([]);
      expect(first.memory.sent.filter((m) => m.to === token)).toEqual([
        {
          to: token,
          title: 'Build your looks',
          body: 'Five pieces in. Build a look from your wardrobe.',
          data: { url: 'robes://looks/new' },
        },
      ]);
      const again = await run();
      expect(again.memory.sent.filter((m) => m.to === token)).toEqual([]);
      await deleteTestUsers(db, ivy);
    });

    it('sends Liberty’s note by email and push, each once, while her looks wait', async () => {
      const joy = await createTestUser(db, 'Joy Notify');
      await repos.profiles.completeOnboarding(joy);
      await welcomed(joy);
      await db.updateTable('profiles').set({ firstName: 'Joy' }).where('id', '=', joy).execute();
      const token = await onPush(joy);
      const job = await repos.jobs.create(joy, { kind: 'fake', input: {} });
      const setId = await system.styling.createIdea(joy, {
        jobId: job.job.id,
        title: 'Styled by Liberty',
        subtitle: '',
        data: { set: true, source: 'stylist', images: [] },
      });
      for (const name of ['One', 'Two', 'Three']) {
        const look = await repos.looks.create(joy, { name, nameProvisional: false, pieces: [] });
        await db
          .updateTable('looks')
          .set({ source: 'stylist', status: 'suggested', setId })
          .where('id', '=', look.id)
          .execute();
      }
      const first = await run();
      const [mail] = to(first.mailer.sent, `${joy}@test.dev`);
      expect(mail).toMatchObject({
        subject: 'Your three looks are ready',
        fromName: 'Liberty at Robes',
        replyTo: 'annie@test.dev',
      });
      expect(mail?.text).toContain('Joy,');
      expect(mail?.text).toContain('https://app.test/looks?tab=suggested&from=email');
      expect(first.memory.sent.filter((m) => m.to === token)).toEqual([
        expect.objectContaining({
          title: 'Your three looks are ready',
          data: { url: 'robes://looks?tab=suggested' },
        }),
      ]);
      // Not also as "looks ready" for an idea: a stylist's set has only this note.
      expect(to(first.mailer.sent, `${joy}@test.dev`)).toHaveLength(1);
      const again = await run();
      expect(to(again.mailer.sent, `${joy}@test.dev`)).toEqual([]);
      expect(again.memory.sent.filter((m) => m.to === token)).toEqual([]);
      await deleteTestUsers(db, joy);
    });

    describe('test pushes from Admin (Annie, 19 Dec 2026)', () => {
      const request = (userId: string, kind: string, createdAt?: Date) =>
        db
          .insertInto('pushTests')
          .values({ userId, kind, ...(createdAt ? { createdAt } : {}) })
          .returning('id')
          .executeTakeFirstOrThrow()
          .then((r) => r.id);
      const row = (id: string) =>
        db
          .selectFrom('pushTests')
          .select(['sentAt', 'devices'])
          .where('id', '=', id)
          .executeTakeFirstOrThrow();

      it('sends the real words to her phones once, whatever the flags, and leaves the real push due', async () => {
        const kit = await createTestUser(db, 'Kit Notify');
        const token = await onPush(kit);
        const id = await request(kit, 'box_capsule');
        const first = await notifyTick(
          {
            notifier: system.notifier,
            mailer: createMemoryMailer(),
            appUrl: 'https://app.test',
            unsubSecret: SECRET,
            logger,
            push: { sender: createMemoryPushSender(), tokens: system.pushDelivery },
            kindsOn: async () => new Set<string>(),
          },
          NOW,
        );
        expect(first.tested).toBe(1);
        expect(await row(id)).toMatchObject({ sentAt: expect.any(Date), devices: 1 });
        const again = await run();
        expect(again.memory.sent.filter((m) => m.to === token)).toEqual([]);
        expect(
          await db.selectFrom('notifications').select('id').where('userId', '=', kit).execute(),
        ).toEqual([]);
        await deleteTestUsers(db, kit);
      });

      it('delivers the push as composed for the real one', async () => {
        const lou = await createTestUser(db, 'Lou Notify');
        const token = await onPush(lou);
        await request(lou, 'liberty_ready');
        const { memory } = await run();
        expect(memory.sent.filter((m) => m.to === token)).toEqual([
          {
            to: token,
            title: 'Your three looks are ready',
            body: 'Styled by Liberty, from your wardrobe. Keep the ones you’d wear.',
            data: { url: 'robes://looks?tab=suggested' },
          },
        ]);
        await deleteTestUsers(db, lou);
      });

      it('marks a test with no phone as sent to none, and leaves an hour-old one unsent', async () => {
        const max = await createTestUser(db, 'Max Notify');
        const none = await request(max, 'box_look');
        const old = await request(max, 'box_look', new Date(NOW.getTime() - 2 * 60 * 60 * 1000));
        await run();
        expect(await row(none)).toMatchObject({ sentAt: expect.any(Date), devices: 0 });
        expect(await row(old)).toEqual({ sentAt: null, devices: null });
        await deleteTestUsers(db, max);
      });

      it('gives a failed send back for the next tick', async () => {
        const ned = await createTestUser(db, 'Ned Notify');
        await onPush(ned);
        const id = await request(ned, 'box_look');
        const failing: PushSender = { send: () => Promise.reject(new Error('expo down')) };
        await run(createMemoryMailer(), failing as ReturnType<typeof createMemoryPushSender>);
        expect(await row(id)).toEqual({ sentAt: null, devices: null });
        await deleteTestUsers(db, ned);
      });
    });
  });
});
