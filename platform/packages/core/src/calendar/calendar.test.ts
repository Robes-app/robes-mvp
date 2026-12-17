import { describe, expect, it } from 'vitest';
import {
  addDays,
  DIARY_PAGE,
  DIARY_WEEKS,
  dayLooks,
  daysBetween,
  diaryDays,
  diaryMarks,
  diaryPages,
  diaryPick,
  diaryWindow,
  inviteDay,
  longDate,
  monthGrid,
  monthLabel,
  monthLong,
  nextDaySlot,
  shiftMonth,
  WEEKDAYS_SHORT,
  weekdayDay,
  weekdayLong,
  weekdayShort,
} from './index';

describe('calendar', () => {
  it('builds a Monday-first month grid', () => {
    const october = monthGrid('2026-10');
    expect(october).toMatchObject({ from: '2026-10-01', days: 31 });
    // 1 Oct 2026 is a Thursday: three blank cells first.
    expect(october.cells.slice(0, 4)).toEqual([null, null, null, '2026-10-01']);
    expect(october.cells.length % 7).toBe(0);
    expect(monthGrid('2027-02').days).toBe(28);
  });

  it('moves across months and years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
    expect(daysBetween('2026-10-28', '2026-10-21')).toBe(-7);
    // Across a clock change the count is still whole days.
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(monthLabel('2026-10')).toBe('October 2026');
  });
});

describe('day planning', () => {
  it('groups a window by week, today first', async () => {
    const { weekGroups } = await import('./index');
    // Wednesday 14 Oct 2026 → Sunday 25 Oct.
    const days = Array.from({ length: 12 }, (_, i) => ({ date: addDays('2026-10-14', i) }));
    const groups = weekGroups(days, '2026-10-14');
    expect(groups.map((g) => g.days.length)).toEqual([5, 7]);
    expect(groups[0]).toMatchObject({ range: null, wholeWeek: false });
    expect(groups[1]?.range).toBe('19–25 Oct');
    // From a Monday the first group is the whole week.
    expect(weekGroups([{ date: '2026-10-19' }], '2026-10-19')[0]?.wholeWeek).toBe(true);
  });

  it('labels ranges across months and long dates', async () => {
    const { rangeLabel, longDate, weekdayShort, mondayOf } = await import('./index');
    expect(rangeLabel('2026-09-28', '2026-10-04')).toBe('28 Sep – 4 Oct');
    expect(rangeLabel('2026-10-05', '2026-10-11')).toBe('5–11 Oct');
    const { dayMonth } = await import('./index');
    expect(dayMonth('2026-09-06')).toBe('6 Sep');
    expect(longDate('2026-10-13')).toBe('Tuesday 13 October');
    const { lookDateName } = await import('./index');
    expect(lookDateName('2026-10-28')).toBe('Wednesday 28 Oct');
    // Never "Sept": the month comes from the table.
    expect(lookDateName('2026-09-08')).toBe('Tuesday 8 Sep');
    const { weekdayDayMonth } = await import('./index');
    expect(weekdayDayMonth('2026-09-08')).toBe('Tue 8 Sep');
    expect(weekdayShort('2026-10-13')).toBe('Tue');
    expect(mondayOf('2026-10-18')).toBe('2026-10-12');
  });

  it('summarises a day: her words, else the one look, else a count', async () => {
    const { daySummary } = await import('./index');
    const look = (name: string, n: number) => ({ name, pieces: Array.from({ length: n }) });
    expect(daySummary([])).toEqual({ name: null, looks: 0, pieces: 0 });
    expect(daySummary([{ activity: null, look: look('Errands', 3) }])).toEqual({
      name: 'Errands',
      looks: 1,
      pieces: 3,
    });
    expect(
      daySummary([
        { activity: null, look: look('A', 2) },
        { activity: ' Gallery opening ', look: look('B', 4) },
      ]),
    ).toEqual({ name: 'Gallery opening', looks: 2, pieces: 6 });
    expect(
      daySummary([
        { activity: null, look: look('A', 1) },
        { activity: null, look: look('B', 1) },
      ]).name,
    ).toBeNull();
    // Her name for the day leads, with or without looks on it.
    expect(daySummary([], 'Gallery opening').name).toBe('Gallery opening');
    expect(daySummary([{ activity: 'Office', look: look('A', 1) }], 'Gallery').name).toBe(
      'Gallery',
    );
  });
});

describe('trip bands', () => {
  it('runs a trip through its cells, rounding only its ends and heading each week', async () => {
    const { tripBands } = await import('./index');
    const grid = monthGrid('2026-10');
    const bands = tripBands(
      [{ id: 't1', destination: 'Lisbon', dateFrom: '2026-10-10', dateTo: '2026-10-13' }],
      grid.cells,
    );
    expect([...bands.keys()]).toEqual(['2026-10-10', '2026-10-11', '2026-10-12', '2026-10-13']);
    expect(bands.get('2026-10-10')).toMatchObject({ first: true, last: false, head: true });
    // 12 Oct is a Monday: the run continues on a new week row, headed again.
    expect(bands.get('2026-10-12')).toMatchObject({ first: false, head: true });
    expect(bands.get('2026-10-11')?.head).toBe(false);
    expect(bands.get('2026-10-13')).toMatchObject({ last: true, range: '10–13 Oct' });
  });

  it('offers today and the fortnight after, the named day preset only when it is one of them', () => {
    const { days, preset } = diaryDays('2026-10-30', '2026-11-02');
    expect(days).toHaveLength(14);
    expect(days[0]).toBe('2026-10-30');
    expect(days[13]).toBe('2026-11-12');
    expect(preset).toBe('2026-11-02');
    expect(diaryDays('2026-10-30', '2026-10-29').preset).toBeNull();
    expect(diaryDays('2026-10-30', null).preset).toBeNull();
    expect(diaryDays('2026-10-30', '2026-12-25').preset).toBeNull();
  });
});

describe('diaryPick', () => {
  const clear = { pinned: false, worn: false, filed: false };

  // Audit F4 (Annie, 16 Nov): a day that holds a look is marked by its dot, never by a line.
  it('files a look on a day ahead, and says nothing of what is already there', () => {
    expect(diaryPick('2026-10-25', '2026-10-23', clear)).toEqual({
      past: false,
      suffix: null,
      action: 'put',
    });
    expect(diaryPick('2026-10-25', '2026-10-23', { ...clear, filed: true }).suffix).toBeNull();
  });

  it('opens the day when this look is already pinned to it', () => {
    expect(diaryPick('2026-10-25', '2026-10-23', { ...clear, pinned: true }).action).toBe(
      'already',
    );
  });

  // Beta's retro path, which the day-pill sheet could not reach at all.
  it('records a wear on a day gone by, and refuses a second one', () => {
    expect(diaryPick('2026-10-20', '2026-10-23', clear)).toEqual({
      past: true,
      suffix: 'worn',
      action: 'record',
    });
    expect(diaryPick('2026-10-20', '2026-10-23', { ...clear, worn: true }).action).toBe('recorded');
  });

  it('treats today as a day ahead, so it files rather than records', () => {
    expect(diaryPick('2026-10-23', '2026-10-23', clear).action).toBe('put');
  });
});

describe('diaryMarks', () => {
  const day = (date: string, ...ids: string[]) => ({
    date,
    entries: ids.map((id) => ({ look: { id } })),
  });

  it('marks every wear of the look, not only the last, as worn and filed', () => {
    const m = diaryMarks([day('2026-10-01'), day('2026-10-02', 'b')], 'a', [
      '2026-10-03',
      '2026-09-12',
      null,
    ]);
    expect([...m.worn].sort()).toEqual(['2026-09-12', '2026-10-03']);
    expect([...m.filed].sort()).toEqual(['2026-09-12', '2026-10-02', '2026-10-03']);
    expect(m.pinned.size).toBe(0);
  });

  it('knows the days this look is pinned to', () => {
    const m = diaryMarks([day('2026-10-02', 'b', 'a'), day('2026-10-04', 'b')], 'a', []);
    expect([...m.pinned]).toEqual(['2026-10-02']);
    expect(diaryMarks([day('2026-10-02', 'a')], null, []).pinned.size).toBe(0);
  });
});

describe('weekdays', () => {
  it('heads a Monday-first month from one table, and names a day from it', () => {
    expect(WEEKDAYS_SHORT).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    // 1 Oct 2026 is a Thursday: monthGrid pads three cells, so the heads line up over it.
    expect(monthGrid('2026-10').cells.indexOf('2026-10-01')).toBe(3);
    expect(weekdayShort('2026-10-01')).toBe(WEEKDAYS_SHORT[3]);
    expect(weekdayShort('2026-10-04')).toBe('Sun');
    expect(weekdayShort('2026-10-05')).toBe('Mon');
  });
});

describe('names come from the tables', () => {
  it('reads every month and weekday in full, the same everywhere', () => {
    expect(monthLabel('2026-09')).toBe('September 2026');
    expect(longDate('2026-09-08')).toBe('Tuesday 8 September');
    expect(weekdayLong('2026-10-28')).toBe('Wednesday');
    expect(monthLong('2026-09-30')).toBe('September');
    expect(weekdayLong('2026-11-01')).toBe('Sunday');
  });
});

describe('the diary window', () => {
  // Annie, 16 Nov: today is always centred, never first on a Monday or last on a Sunday.
  it('is three pages with today in the middle of the middle one, every date present', () => {
    // 2 Nov 2026 is a Monday: today sits fourth of seven, three days either side.
    const w = diaryWindow('2026-11-02');
    expect([w.from, w.to]).toEqual(['2026-10-23', '2026-11-12']);
    expect(w.days).toHaveLength(DIARY_WEEKS * DIARY_PAGE);
    const pages = diaryPages(w.days);
    expect(pages.map((p) => p.length)).toEqual([7, 7, 7]);
    expect(pages[1]?.[3]).toBe('2026-11-02');
    // A Sunday is centred the same way.
    const sunday = diaryWindow('2026-11-08');
    expect([sunday.from, sunday.to]).toEqual(['2026-10-29', '2026-11-18']);
    expect(diaryPages(sunday.days)[1]?.[3]).toBe('2026-11-08');
    expect(weekdayDay('2026-11-03')).toBe('Tue 3');
  });

  it('orders a day by time, keeping her order within a time', () => {
    const e = (slot: string, position: number) => ({ slot, position });
    const day = [e('evening', 0), e('day', 1), e('morning', 2), e('day', 3)];
    expect(dayLooks(day).map((x) => `${x.slot}${x.position}`)).toEqual([
      'morning2',
      'day1',
      'day3',
      'evening0',
    ]);
    expect(dayLooks([])).toEqual([]);
  });

  it('gives a new look Day, then Evening, never Morning', () => {
    expect(nextDaySlot([])).toBe('day');
    expect(nextDaySlot(['day'])).toBe('evening');
    expect(nextDaySlot(['morning'])).toBe('evening');
    expect(nextDaySlot(['evening'])).toBe('day');
    expect(nextDaySlot(['day', 'evening'])).toBe('day');
    expect(nextDaySlot(['morning', 'day', 'evening'])).toBe('day');
  });
});

// "Name the day" on one row only: the first day with no name and no looks.
describe('inviteDay', () => {
  const look = { activity: null, look: { name: 'The Urban Uniform', pieces: [] } };
  it('is the first day still empty', () => {
    expect(
      inviteDay([
        { date: '2026-11-15', name: null, entries: [look] },
        { date: '2026-11-16', name: 'Dublin', entries: [] },
        { date: '2026-11-17', name: null, entries: [] },
        { date: '2026-11-18', name: null, entries: [] },
      ]),
    ).toBe('2026-11-17');
  });
  it('is none when every day has a name or a look', () => {
    expect(inviteDay([{ date: '2026-11-15', name: 'Office', entries: [] }])).toBeNull();
  });
});
