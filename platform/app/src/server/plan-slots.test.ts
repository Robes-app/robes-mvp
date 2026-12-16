import { APP_VERSION_HEADER } from '@robes/api';
import { describe, expect, it } from 'vitest';
import { forSlotClient, knowsMorning } from './plan-slots';

const req = (version?: string) =>
  new Request('https://app.test/api/v1/today', {
    headers: version ? { [APP_VERSION_HEADER]: version } : {},
  });

describe('plan slots for older builds', () => {
  it('serves Morning to the web and to builds that know it', () => {
    expect(knowsMorning(req())).toBe(true);
    expect(knowsMorning(req('0.11.0'))).toBe(true);
    expect(knowsMorning(req('0.10.0'))).toBe(false);
    expect(knowsMorning(req('0.8.0'))).toBe(false);
  });

  it('reads Morning as Day for an older build, and changes nothing else', () => {
    const body = {
      days: [
        {
          date: '2026-12-17',
          entries: [
            { id: 'a', slot: 'morning', look: { id: 'l1', slot: 'morning' } },
            { id: 'b', slot: 'evening', look: { id: 'l2' } },
          ],
        },
      ],
      today: [{ entry: { id: 'c', slot: 'morning', look: { id: 'l3' } }, worn: false }],
    };
    const old = forSlotClient(body, req('0.10.0'));
    expect(old.days[0]?.entries.map((e) => e.slot)).toEqual(['day', 'evening']);
    expect(old.days[0]?.entries[0]?.look.slot).toBe('morning');
    expect(old.today[0]?.entry.slot).toBe('day');
    expect(forSlotClient(body, req('0.11.0'))).toBe(body);
    expect(body.days[0]?.entries[0]?.slot).toBe('morning');
  });
});
