import { describe, expect, it } from 'vitest';
import {
  boxStageDue,
  decide,
  isoWeek,
  localParts,
  type NotifyState,
  plan,
  type Recipient,
  weekOneNext,
} from './rules';

const DAY = 86_400_000;
const NOW = new Date('2026-09-24T06:10:00Z'); // 07:10 in Dublin (IST)
// Sequence mails wait for her 08:00–20:00 (7-day brief delta 6).
const MID = new Date('2026-09-24T09:10:00Z'); // 10:10 in Dublin
const user = (over: Partial<Recipient> = {}): Recipient => ({
  id: 'u1',
  email: 'niall@test.dev',
  timezone: 'Europe/Dublin',
  prefs: { looksReady: true, morningCue: true, nudges: true, receipts: true },
  createdAt: new Date(NOW.getTime() - 30 * DAY),
  ...over,
});
// Her welcome has gone (every account gets one once); the welcome's own tests start without it.
const state = (over: Partial<NotifyState> = {}): NotifyState => ({
  onceSent: ['welcome'],
  ledger: [],
  latestIdea: null,
  readyPieces: 0,
  looks: 0,
  plan: [],
  ...over,
});
// Five pieces, the fifth added `ago` ms before `at`, and a phone to push to.
const five = (at: Date, ago: number): Partial<NotifyState> => ({
  hasPush: true,
  box: { pieces: 5, reachedAt: { look: new Date(at.getTime() - ago) } },
});
const idea = {
  id: 'i1',
  title: 'Camel coat',
  readyFrames: 1,
  createdAt: new Date(NOW.getTime() - DAY),
};

describe('notify rules', () => {
  it('reads her clock, not the server’s', () => {
    expect(localParts(NOW, 'Europe/Dublin')).toMatchObject({ date: '2026-09-24', hour: 7 });
    expect(localParts(NOW, 'Australia/Sydney')).toMatchObject({ date: '2026-09-24', hour: 16 });
    expect(localParts(NOW, 'Not/AZone').date).toBe('2026-09-24');
    expect(isoWeek('2026-09-24')).toBe('2026-W39');
    expect(isoWeek('2027-01-01')).toBe('2026-W53');
  });

  it('sends looks_ready once per idea, once the hero frame is ready, only within 48 h', () => {
    expect(decide(user(), state({ latestIdea: idea }), MID)[0]).toMatchObject({
      kind: 'looks_ready',
      ref: 'i1',
    });
    expect(decide(user(), state({ latestIdea: { ...idea, readyFrames: 0 } }), MID)).toEqual([]);
    const old = { ...idea, createdAt: new Date(NOW.getTime() - 3 * DAY) };
    expect(decide(user(), state({ latestIdea: old }), MID)).toEqual([]);
    const sent = [{ kind: 'looks_ready', ref: 'i1', sentAt: new Date(NOW.getTime() - 2 * DAY) }];
    // Sent: the next day she hears pick_one instead, if she kept nothing.
    expect(decide(user(), state({ latestIdea: idea, ledger: sent }), MID)[0]?.kind).toBe(
      'pick_one',
    );
    const kept = {
      looks: 1,
      plan: [{ date: '2026-09-25', lookName: 'x', activity: null, slot: 'day' }],
    };
    expect(decide(user(), state({ latestIdea: idea, ledger: sent, ...kept }), MID)).toEqual([]);
    expect(
      decide(
        user({ prefs: { ...user().prefs, looksReady: false } }),
        state({ latestIdea: idea, ...kept }),
        MID,
      ),
    ).toEqual([]);
  });

  it('sends at most one sequence email per local day', () => {
    const today = [{ kind: 'box_look', ref: 'look', sentAt: new Date(NOW.getTime() - 3_600_000) }];
    expect(decide(user(), state({ latestIdea: idea, ledger: today }), MID)).toEqual([]);
  });

  it('nudges only when she opted in', () => {
    const boxed = state(five(MID, 2 * DAY));
    expect(decide(user(), boxed, MID)[0]?.kind).toBe('box_look');
    expect(decide(user({ prefs: { ...user().prefs, nudges: false } }), boxed, MID)).toEqual([]);
    expect(decide(user(), state(five(MID, 3_600_000)), MID)).toEqual([]);
  });

  it('week_empty needs an empty week, once per ISO week and not within 14 days', () => {
    expect(decide(user(), state({ looks: 2 }), MID)[0]).toMatchObject({
      kind: 'week_empty',
      ref: '2026-W39',
    });
    const planned = [{ date: '2026-09-26', lookName: 'Office', activity: null, slot: 'day' }];
    expect(decide(user(), state({ looks: 2, plan: planned }), MID)).toEqual([]);
    const recent = [
      { kind: 'week_empty', ref: '2026-W38', sentAt: new Date(NOW.getTime() - 8 * DAY) },
    ];
    expect(decide(user(), state({ looks: 2, ledger: recent }), MID)).toEqual([]);
  });

  it('sends the morning cue at 07:00 her time, only on a planned day, once', () => {
    const plan = [
      { date: '2026-09-24', lookName: 'Gallery opening', activity: 'Board meeting', slot: 'day' },
    ];
    const nudgesOff = user({ prefs: { ...user().prefs, nudges: false } });
    expect(decide(nudgesOff, state({ plan }), NOW)).toEqual([
      expect.objectContaining({
        kind: 'morning',
        ref: '2026-09-24',
        title: 'Board meeting',
        look: 'Gallery opening',
        weekday: 'Thursday',
      }),
    ]);
    expect(decide(nudgesOff, state({ plan }), new Date(NOW.getTime() + 3_600_000))).toEqual([]);
    const sent = [{ kind: 'morning', ref: '2026-09-24', sentAt: NOW }];
    expect(decide(nudgesOff, state({ plan, ledger: sent }), NOW)).toEqual([]);
    expect(decide(nudgesOff, state(), NOW)).toEqual([]);
  });

  it('an overnight look is enough for the morning cue, and opens that look', () => {
    const nudgesOff = user({ prefs: { ...user().prefs, nudges: false } });
    const overnight = [{ id: 'daily-1', date: '2026-09-24', headline: 'Linen and loafers' }];
    expect(decide(nudgesOff, state({ overnight }), NOW)).toEqual([
      expect.objectContaining({
        kind: 'morning',
        ref: '2026-09-24',
        title: 'Linen and loafers',
        dailyLookId: 'daily-1',
      }),
    ]);
    // A planned day still wins; yesterday's overnight look doesn't count; the pref is respected.
    const plan = [{ date: '2026-09-24', lookName: 'Office', activity: null, slot: 'day' }];
    expect(decide(nudgesOff, state({ overnight, plan }), NOW)[0]).not.toHaveProperty('dailyLookId');
    const old = [{ id: 'daily-0', date: '2026-09-23', headline: 'x' }];
    expect(decide(nudgesOff, state({ overnight: old }), NOW)).toEqual([]);
    const off = user({ prefs: { ...user().prefs, nudges: false, morningCue: false } });
    expect(decide(off, state({ overnight }), NOW)).toEqual([]);
  });

  it('nudges look_waiting once when she has a saved look and no model, after her first day', () => {
    const waiting = state({
      looks: 1,
      hasModel: false,
      newestLook: { id: 'l1', name: 'Gallery opening' },
    });
    expect(decide(user(), waiting, MID)[0]).toMatchObject({
      kind: 'look_waiting',
      ref: 'l1',
      look: 'Gallery opening',
    });
    expect(decide(user(), { ...waiting, hasModel: true }, MID)[0]?.kind).not.toBe('look_waiting');
    // Unknown model state never nudges.
    expect(decide(user(), { ...waiting, hasModel: undefined }, MID)[0]?.kind).not.toBe(
      'look_waiting',
    );
    const newcomer = user({ createdAt: new Date(NOW.getTime() - 3_600_000) });
    expect(decide(newcomer, waiting, MID)[0]?.kind).not.toBe('look_waiting');
    const sent = [{ kind: 'look_waiting', ref: 'l0', sentAt: new Date(NOW.getTime() - 5 * DAY) }];
    expect(decide(user(), { ...waiting, ledger: sent }, MID)[0]?.kind).not.toBe('look_waiting');
    expect(decide(user({ prefs: { ...user().prefs, nudges: false } }), waiting, MID)).toEqual([]);
  });

  it('waits for her 08:00–20:00 for sequence mail', () => {
    const boxed = state(five(MID, 2 * DAY));
    expect(decide(user(), boxed, NOW)).toEqual([]);
    expect(decide(user(), boxed, new Date('2026-09-24T19:30:00Z'))).toEqual([]);
    expect(decide(user(), boxed, MID)[0]?.kind).toBe('box_look');
  });
});

describe('the first seven days (legacy 7-day brief)', () => {
  const joined = (hours: number) =>
    user({ createdAt: new Date(MID.getTime() - hours * 3_600_000) });
  const welcomed = (over: Partial<NotifyState> = {}) => state(over);
  const fresh = (over: Partial<NotifyState> = {}) => state({ onceSent: [], ...over });

  it('welcome: on her first day, before anything else, whatever her preferences; once', () => {
    expect(decide(joined(0), fresh(), MID)[0]).toMatchObject({
      kind: 'welcome',
      ref: 'welcome',
      pref: 'nudges',
    });
    // Not a nudge: it goes with every email preference off.
    const quiet = user({
      createdAt: MID,
      prefs: { looksReady: false, morningCue: false, nudges: false, receipts: false },
    });
    expect(decide(quiet, fresh(), MID)[0]?.kind).toBe('welcome');
    // Ahead of first_piece and the box's first stage on the same day.
    const busy = fresh({ started: false, ...five(MID, 2 * DAY) });
    expect(plan(joined(5), busy, MID).sequence.map((m) => m.kind)).toEqual([
      'welcome',
      'first_piece',
      'box_look',
    ]);
    // Inside her 08:00–20:00 only.
    expect(decide(joined(0), fresh(), NOW)).toEqual([]);
    expect(decide(joined(47), fresh(), MID)[0]?.kind).toBe('welcome');
    // Once, ever.
    expect(decide(joined(5), welcomed(), MID)).toEqual([]);
  });

  it('welcome: everyone already on the trial gets it once, unless she turned the nudges off', () => {
    expect(decide(joined(49), fresh(), MID)[0]?.kind).toBe('welcome');
    expect(decide(user(), fresh(), MID)[0]?.kind).toBe('welcome');
    // Nudges off by default is no answer from her; turned off by her, it is.
    const offByDefault = user({ prefs: { ...user().prefs, nudges: false } });
    expect(decide(offByDefault, fresh(), MID)[0]?.kind).toBe('welcome');
    expect(decide(user({ stoppedNudges: true }), fresh(), MID)).toEqual([]);
    // In her first two days it goes whatever she has set.
    expect(decide(joined(5), fresh(), MID)[0]?.kind).toBe('welcome');
    expect(decide({ ...joined(5), stoppedNudges: true }, fresh(), MID)[0]?.kind).toBe('welcome');
    expect(decide(user(), welcomed(), MID).map((m) => m.kind)).not.toContain('welcome');
  });

  it('first_piece: four hours in and nothing filed or styled, once', () => {
    expect(decide(joined(5), welcomed({ started: false }), MID)[0]).toMatchObject({
      kind: 'first_piece',
      ref: 'first',
      pref: 'nudges',
    });
    // A nudge: the nudges preference, and only inside her first two days.
    const off = user({
      createdAt: new Date(MID.getTime() - 5 * 3_600_000),
      prefs: { ...user().prefs, nudges: false },
    });
    expect(decide(off, welcomed({ started: false }), MID)).toEqual([]);
    expect(decide(joined(24 * 30), welcomed({ started: false }), MID)).toEqual([]);
    expect(decide(joined(3), welcomed({ started: false }), MID)).toEqual([]);
    expect(decide(joined(5), welcomed({ started: true }), MID)).toEqual([]);
    // Unknown never mails.
    expect(decide(joined(5), welcomed(), MID)).toEqual([]);
    const sent = [{ kind: 'first_piece', ref: 'first', sentAt: new Date(MID.getTime() - 2 * DAY) }];
    expect(decide(joined(60), welcomed({ started: false, ledger: sent }), MID)).toEqual([]);
  });

  it('pick_one: a day after the three ways, nothing kept — ahead of look_waiting', () => {
    const shown = { ...idea, createdAt: new Date(MID.getTime() - 25 * 3_600_000) };
    const sent = [{ kind: 'looks_ready', ref: 'i1', sentAt: new Date(MID.getTime() - 2 * DAY) }];
    expect(decide(joined(30), welcomed({ latestIdea: shown, ledger: sent }), MID)[0]).toMatchObject(
      {
        kind: 'pick_one',
        ref: 'i1',
        piece: 'Camel coat',
      },
    );
    const fresh = { ...idea, createdAt: new Date(MID.getTime() - 3_600_000) };
    expect(decide(joined(30), welcomed({ latestIdea: fresh, ledger: sent }), MID)).toEqual([]);
  });

  it('the model nudge on day 2 is push only and needs a device', () => {
    const look = { looks: 1, hasModel: false, newestLook: { id: 'l1', name: 'Office' } };
    const waited = [
      { kind: 'look_waiting', ref: 'l1', sentAt: new Date(MID.getTime() - DAY - 60_000) },
    ];
    const plan = [{ date: '2026-09-25', lookName: 'x', activity: null, slot: 'day' }];
    const day2 = state({ ...look, ledger: waited, plan, readyPieces: 6 });
    expect(decide(joined(50), { ...day2, hasPush: true }, MID)[0]).toMatchObject({
      kind: 'model_nudge',
      channel: 'push',
      look: 'Office',
    });
    expect(decide(joined(50), day2, MID)).toEqual([]);
    // The day-4 batch push is retired (the box's stages replace it).
    const day4 = state({ hasModel: true, readyPieces: 3, hasPush: true, plan });
    expect(decide(joined(100), day4, MID)).toEqual([]);
  });

  it('week_one on day 6: her week in words and the first tier she has not reached', () => {
    const plan = [{ date: '2026-09-24', lookName: 'Office', activity: null, slot: 'day' }];
    const s = state({ readyPieces: 7, looks: 2, hasModel: true, plan });
    expect(decide(joined(6 * 24 + 1), s, MID)[0]).toMatchObject({
      kind: 'week_one',
      ref: 'week1',
      counts: { pieces: 7, looks: 2, model: true, dressed: 'Thursday' },
      next: 'wear',
    });
    expect(weekOneNext(state({ looks: 1, hasModel: false, plan }), '2026-09-24')).toBe('model');
    expect(weekOneNext(state({ readyPieces: 2, hasModel: true }), '2026-09-24')).toBe('five');
    expect(weekOneNext(state({ readyPieces: 6, hasModel: true }), '2026-09-24')).toBe('plan');
    const worn = [{ ...plan[0], worn: true }] as NotifyState['plan'];
    expect(weekOneNext(state({ readyPieces: 6, plan: worn }), '2026-09-24')).toBe('done');
  });

  it('plan_a_day: week_empty from day 5', () => {
    expect(decide(joined(5 * 24 + 1), state({ looks: 1 }), MID)[0]?.kind).toBe('week_empty');
    expect(decide(joined(4 * 24), state({ looks: 1 }), MID)).toEqual([]);
  });

  it('Wore it? at 19:00 on a dressed day not yet worn, by push only', () => {
    const evening = new Date('2026-09-24T18:05:00Z'); // 19:05 in Dublin
    const plan = [{ date: '2026-09-24', lookName: 'Office', activity: null, slot: 'day' }];
    const off = user({ prefs: { ...user().prefs, nudges: false } });
    expect(decide(off, state({ plan, hasPush: true }), evening)).toEqual([
      expect.objectContaining({ kind: 'wore_it', ref: '2026-09-24', channel: 'push' }),
    ]);
    expect(decide(off, state({ plan }), evening)).toEqual([]);
    const worn = [{ ...plan[0], worn: true }] as NotifyState['plan'];
    expect(decide(off, state({ plan: worn, hasPush: true }), evening)).toEqual([]);
  });

  it('one-time kinds read her whole ledger, not the 30-day window', () => {
    const boxed = state(five(MID, 2 * DAY));
    expect(decide(user(), boxed, MID)[0]?.kind).toBe('box_look');
    expect(decide(user(), { ...boxed, onceSent: ['welcome', 'box_look'] }, MID)).toEqual([]);
    const waiting = state({
      looks: 1,
      hasModel: false,
      newestLook: { id: 'l9', name: 'A newer look' },
      onceSent: ['welcome', 'look_waiting'],
      plan: [{ date: '2026-09-25', lookName: 'x', activity: null, slot: 'day' }],
    });
    expect(decide(user(), waiting, MID)).toEqual([]);
  });

  it('an old or migrated account is never swept into the first week', () => {
    const old = user({ createdAt: new Date(MID.getTime() - 400 * DAY) });
    const s = state({
      started: false,
      hasPush: true,
      looks: 1,
      hasModel: false,
      newestLook: { id: 'l1', name: 'Office' },
      onceSent: ['welcome', 'look_waiting'],
      plan: [{ date: '2026-09-25', lookName: 'x', activity: null, slot: 'day' }],
    });
    expect(decide(old, s, MID)).toEqual([]);
    // Only Annie's welcome reaches her, if she has not had it.
    expect(decide(old, { ...s, onceSent: ['look_waiting'] }, MID).map((m) => m.kind)).toEqual([
      'welcome',
    ]);
  });

  it('plan() ranks every eligible message so a collision falls through to the next', () => {
    const s = state({ started: false, ...five(MID, 2 * DAY) });
    const { sequence } = plan(joined(5), { ...s, onceSent: ['welcome'] }, MID);
    expect(sequence.map((m) => m.kind)).toEqual(['first_piece', 'box_look']);
  });
});

describe('the wardrobe box (Annie, 15 Dec 2026)', () => {
  const at = (n: number) => new Date(MID.getTime() - n);
  const box = (pieces: number, reachedAt: NonNullable<NotifyState['box']>['reachedAt']) =>
    state({ hasPush: true, box: { pieces, reachedAt } });

  it('pushes each stage a day after she reaches it, opening the composer, once ever', () => {
    const stages = [
      [5, 'look'],
      [15, 'capsule'],
      [30, 'occasions'],
      [50, 'liberty'],
    ] as const;
    for (const [pieces, stage] of stages) {
      const s = box(pieces, { [stage]: at(DAY + 60_000) });
      expect(decide(user(), s, MID)[0]).toEqual({
        kind: `box_${stage}`,
        ref: stage,
        pref: 'nudges',
        channel: 'push',
        stage,
      });
      expect(decide(user(), { ...s, onceSent: ['welcome', `box_${stage}`] }, MID)).toEqual([]);
    }
  });

  it('waits a day, and past a week the stage is stale (so no backfill)', () => {
    expect(boxStageDue(box(5, { look: at(DAY - 60_000) }), MID)).toBeNull();
    expect(boxStageDue(box(5, { look: at(DAY) }), MID)).toBe('look');
    expect(boxStageDue(box(5, { look: at(7 * DAY - 60_000) }), MID)).toBe('look');
    expect(boxStageDue(box(5, { look: at(7 * DAY) }), MID)).toBeNull();
  });

  it('only while she still holds the stage, and only the highest one', () => {
    // Deleted back below five before the push was due.
    expect(boxStageDue(box(4, { look: at(2 * DAY) }), MID)).toBeNull();
    // Past 15 within the day: the five push never goes, the capsule one goes tomorrow.
    const both = box(15, { look: at(3 * DAY), capsule: at(3_600_000) });
    expect(boxStageDue(both, MID)).toBeNull();
    expect(boxStageDue(both, new Date(MID.getTime() + DAY))).toBe('capsule');
  });

  it('needs a phone and her nudges on', () => {
    const s = box(5, { look: at(2 * DAY) });
    expect(decide(user(), { ...s, hasPush: false }, MID)).toEqual([]);
    expect(decide(user({ prefs: { ...user().prefs, nudges: false } }), s, MID)).toEqual([]);
  });

  it('says nothing of looks on their way once Liberty has sent them', () => {
    const s = box(50, { liberty: at(2 * DAY) });
    expect(boxStageDue(s, MID)).toBe('liberty');
    const sent = { id: 'set1', sentAt: at(DAY), waiting: 0 };
    expect(boxStageDue({ ...s, liberty: sent }, MID)).toBeNull();
  });
});

describe('Liberty’s looks ready (Annie, 15 Dec 2026)', () => {
  const set = (over: Partial<NonNullable<NotifyState['liberty']>> = {}) =>
    state({
      liberty: { id: 'set1', sentAt: new Date(MID.getTime() - 3_600_000), waiting: 3, ...over },
    });

  it('goes once ever, under her looks-ready preference, with her first name', () => {
    expect(decide(user({ firstName: ' Chloe ' }), set(), MID)[0]).toEqual({
      kind: 'liberty_ready',
      ref: 'set1',
      pref: 'looksReady',
      firstName: 'Chloe',
    });
    expect(decide(user(), set(), MID)[0]).toMatchObject({ firstName: null });
    const sent = [
      { kind: 'liberty_ready', ref: 'set1', sentAt: new Date(MID.getTime() - 2 * DAY) },
    ];
    expect(decide(user(), { ...set(), ledger: sent }, MID)).toEqual([]);
    // A later send from the workbench is quiet: the note is for her first three looks.
    const later = set({ id: 'set2' });
    expect(decide(user(), { ...later, onceSent: ['welcome', 'liberty_ready'] }, MID)).toEqual([]);
    expect(decide(user({ prefs: { ...user().prefs, looksReady: false } }), set(), MID)).toEqual([]);
  });

  it('only while a look still waits and within a week of the send', () => {
    expect(decide(user(), set({ waiting: 0 }), MID)).toEqual([]);
    expect(decide(user(), set({ sentAt: new Date(MID.getTime() - 8 * DAY) }), MID)).toEqual([]);
  });

  it('leads the day, and waits for her 08:00–20:00', () => {
    const s = { ...set(), ...five(MID, 2 * DAY) };
    expect(plan(user(), s, MID).sequence.map((m) => m.kind)).toEqual(['liberty_ready', 'box_look']);
    expect(decide(user(), set(), NOW)).toEqual([]);
  });
});
