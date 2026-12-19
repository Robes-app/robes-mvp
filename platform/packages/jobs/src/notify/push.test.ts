import { describe, expect, it, vi } from 'vitest';
import { composePush, composeTestPush, createExpoPushSender, EXPO_PUSH_URL } from './push';
import { composeEmail } from './tick';

const msg = (to: string) => ({ to, title: 't', body: 'b', data: { url: 'robes://plan' } });

describe('Expo push sender', () => {
  it('sends in batches of 100 with the access token', async () => {
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return new Response(JSON.stringify({ data: Array(n).fill({ status: 'ok' }) }));
    });
    const sender = createExpoPushSender({ accessToken: 'tok', fetch: fetch as never });
    await sender.send(Array.from({ length: 250 }, (_, i) => msg(`ExponentPushToken[${i}]`)));
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls[0]?.[0]).toBe(EXPO_PUSH_URL);
    const headers = (fetch.mock.calls[0]?.[1]?.headers ?? {}) as Record<string, string>;
    expect(headers.authorization).toBe('Bearer tok');
    expect((JSON.parse(String(fetch.mock.calls[2]?.[1]?.body)) as unknown[]).length).toBe(50);
  });

  it('reports DeviceNotRegistered tokens and fails without leaking the provider body', async () => {
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [
              { status: 'ok' },
              { status: 'error', details: { error: 'DeviceNotRegistered' } },
              { status: 'error', details: { error: 'MessageRateExceeded' } },
            ],
          }),
        ),
    );
    const sender = createExpoPushSender({ fetch: fetch as never });
    const out = await sender.send([msg('a'), msg('b'), msg('c')]);
    expect(out.deadTokens).toEqual(['b']);
    const failing = createExpoPushSender({
      fetch: (async () => new Response('secret detail', { status: 500 })) as never,
    });
    await expect(failing.send([msg('a')])).rejects.toThrow('push send failed (500)');
  });

  it('deep links each kind to its screen', () => {
    const ready = composePush({
      kind: 'looks_ready',
      ref: 'i1',
      pref: 'looksReady',
      ideaId: 'i1',
      piece: 'camel coat',
    });
    expect(ready).toMatchObject({
      body: expect.stringMatching(/^Camel coat/),
      data: { url: 'robes://looks/ideas/i1' },
    });
    // A suggested-look set opens its keep-or-pass deck.
    expect(
      composePush({
        kind: 'looks_ready',
        ref: 's1',
        pref: 'looksReady',
        ideaId: 's1',
        piece: 'camel coat',
        set: true,
      }).data,
    ).toEqual({ url: 'robes://looks/deck/s1' });
    const morning = composePush({
      kind: 'morning',
      ref: '2026-09-24',
      pref: 'morningCue',
      date: '2026-09-24',
      weekday: 'Thursday',
      title: 'Board meeting',
      look: 'Gallery',
    });
    expect(morning).toEqual({
      title: 'Thursday · Board meeting',
      body: 'Wearing Gallery.',
      data: { url: 'robes://plan' },
    });
  });
});

describe('overnight morning cue', () => {
  const mail = {
    kind: 'morning' as const,
    ref: '2026-09-24',
    pref: 'morningCue' as const,
    date: '2026-09-24',
    weekday: 'Thursday',
    title: 'Linen and loafers',
    look: null,
    dailyLookId: '11111111-1111-4111-8111-111111111111',
  };

  it('opens the overnight look from push and email', () => {
    expect(composePush(mail).data.url).toBe(`robes://today/looks/${mail.dailyLookId}`);
    const email = composeEmail(
      { appUrl: 'https://app.test', unsubSecret: 'x'.repeat(40) },
      { id: '22222222-2222-4222-8222-222222222222', email: 'niall@test.dev' },
      mail,
    );
    expect(email.subject).toBe('Thursday · Linen and loafers');
    expect(email.text).toContain(`https://app.test/today/looks/${mail.dailyLookId}?from=email`);
    expect(email.text).toContain('Robes dressed you for today.');
  });
});

describe('the wardrobe box and Liberty (Annie, 15 Dec 2026)', () => {
  it('opens the Lookbook composer from every stage push, in the words she approved', () => {
    const stage = (s: 'look' | 'capsule' | 'occasions' | 'liberty') =>
      composePush({ kind: `box_${s}`, ref: s, pref: 'nudges', channel: 'push', stage: s });
    expect(stage('look')).toEqual({
      title: 'Build your looks',
      body: 'Five pieces in. Build a look from your wardrobe.',
      data: { url: 'robes://looks/new' },
    });
    expect(stage('capsule').title).toBe('Your capsule wardrobe');
    expect(stage('occasions').body).toBe(
      'Thirty pieces in. Style a look for any occasion from your wardrobe.',
    );
    expect(stage('liberty').title).toBe('Liberty is styling for you');
    for (const s of ['look', 'capsule', 'occasions', 'liberty'] as const) {
      const { title, body } = stage(s);
      // Never a fraction and never "unlock" outside the box itself.
      expect(`${title} ${body}`).not.toMatch(/\d+\s*\/\s*\d+|\bof\s+\d+|unlock/i);
    }
  });

  const liberty = {
    kind: 'liberty_ready' as const,
    ref: '33333333-3333-4333-8333-333333333333',
    pref: 'looksReady' as const,
    firstName: 'Chloe',
  };

  it('opens Suggested from Liberty’s push', () => {
    expect(composePush(liberty)).toEqual({
      title: 'Your three looks are ready',
      body: 'Styled by Liberty, from your wardrobe. Keep the ones you’d wear.',
      data: { url: 'robes://looks?tab=suggested' },
    });
  });

  it('sends Liberty’s note from her, signed, landing on Suggested', () => {
    const deps = { appUrl: 'https://app.test', unsubSecret: 'x'.repeat(40), replyTo: 'r@test.dev' };
    const to = { id: '22222222-2222-4222-8222-222222222222', email: 'niall@test.dev' };
    const email = composeEmail(deps, to, liberty);
    expect(email).toMatchObject({
      subject: 'Your three looks are ready',
      fromName: 'Liberty at Robes',
      replyTo: 'r@test.dev',
    });
    expect(email.text).toContain('Chloe,');
    expect(email.text).toContain(
      'I’ve browsed your style preferences, and the 50 pieces in your wardrobe, and styled three looks for you.',
    );
    // One query: the tab survives the email marker (it once read "suggested?from=email").
    expect(email.text).toContain(
      'See your three looks: https://app.test/looks?tab=suggested&from=email',
    );
    expect(email.html).toContain('From your stylist');
    expect(email.html).toContain('Your stylist at Robes');
    expect(email.headers?.['List-Unsubscribe']).toContain('/api/v1/public/unsub/');
    // No first name on file: no greeting line.
    const plain = composeEmail(deps, to, { ...liberty, firstName: null });
    expect(plain.text).not.toMatch(/^,/m);
    expect(plain.text.split('\n')[2]).toMatch(/^I’ve browsed/);
  });
});

describe('composeTestPush (Admin › a member, 19 Dec 2026)', () => {
  it('is the real push, word for word and link for link', () => {
    for (const stage of ['look', 'capsule', 'occasions', 'liberty'] as const) {
      expect(composeTestPush(`box_${stage}`)).toEqual(
        composePush({ kind: `box_${stage}`, ref: stage, pref: 'nudges', channel: 'push', stage }),
      );
    }
    expect(composeTestPush('liberty_ready')).toEqual(
      composePush({ kind: 'liberty_ready', ref: 'set', pref: 'looksReady', firstName: 'Ivy' }),
    );
  });
});
