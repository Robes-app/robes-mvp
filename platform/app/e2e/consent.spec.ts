import { gunzipSync } from 'node:zlib';
import { expect, type Page, type Request, test } from '@playwright/test';
import { agreeToAi, answerUsageAsk, isolateClientIp, photographedPiece, signIn } from './helpers';

// The EU ingest host and its assets host (remote config); both must stay silent before consent.
const POSTHOG = /^https:\/\/eu(-assets)?\.i\.posthog\.com\//;

test.beforeEach(({ context }) => isolateClientIp(context));

// Every request to PostHog is recorded (and answered locally) so the test can prove none happen early.
async function watchPostHog(page: Page): Promise<string[]> {
  const hits: string[] = [];
  await page.context().route(POSTHOG, (route) => {
    hits.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  return hits;
}

function watchCsp(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (msg) => {
    if (/Content Security Policy|Refused to/i.test(msg.text())) violations.push(msg.text());
  });
  return violations;
}

type Captured = { event: string; properties: Record<string, unknown> };

// The events in one PostHog ingest request (gzip-js, base64 `data=` or plain JSON).
function eventsIn(req: Request): Captured[] {
  const buf = req.postDataBuffer();
  if (!buf?.length) return [];
  let text = buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf).toString() : buf.toString();
  if (text.startsWith('data=')) {
    text = Buffer.from(decodeURIComponent(text.slice(5)), 'base64').toString();
  }
  try {
    const body = JSON.parse(text) as unknown;
    const list = Array.isArray(body) ? body : ((body as { batch?: unknown[] }).batch ?? [body]);
    return (list as Captured[]).filter((e) => typeof e?.event === 'string');
  } catch {
    return [];
  }
}

// Every event PostHog is sent, as it is sent.
async function watchEvents(page: Page): Promise<{ hits: string[]; events: Captured[] }> {
  const hits: string[] = [];
  const events: Captured[] = [];
  await page.context().route(POSTHOG, (route) => {
    hits.push(route.request().url());
    events.push(...eventsIn(route.request()));
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  return { hits, events };
}

// Create › Style a piece with a piece from her wardrobe → the deck → the first look, saved and put
// in today's diary. (The new-look box that used to lead the Create sheet is retired, look prompt
// PRD D9; the piece door is Style a piece.)
async function saveALook(page: Page, label: string): Promise<void> {
  await agreeToAi(page.request);
  const piece = await (
    await page.request.post('/api/v1/wardrobe/items', { data: { label } })
  ).json();
  expect(piece.id).toBeTruthy();
  // Load afresh so the form lists the piece just filed behind the page's back.
  await page.goto('/looks/style');
  await page.getByRole('button', { name: label }).click();
  await page.getByRole('button', { name: 'Style it' }).click();
  await expect(page.getByTestId(/^deck-card-/)).toBeVisible({ timeout: 30_000 });
  await page.getByTestId(/^deck-card-/).click();
  await expect(page).toHaveURL(/\/look\/[0-9a-f-]{36}$/);
  const lookUrl = page.url();
  // A suggestion's one button is Save look (design "Suggested looks", 23 Nov); saved, she is back
  // on the deck, and the look's own page carries Schedule look. Forward, not a reload, so the app
  // (and its queued events) stays up.
  await page.getByRole('button', { name: 'Save look' }).click();
  await expect(page.getByText('Saved to your lookbook.', { exact: true })).toBeVisible();
  await expect(page).not.toHaveURL(lookUrl);
  await page.goForward();
  await expect(page).toHaveURL(lookUrl);
  await page.getByRole('button', { name: 'Schedule look' }).click();
  await page.getByRole('button', { name: 'Put it in the diary' }).click();
  await expect(page.getByText(/is in your diary for/).first()).toBeVisible();
}

// Asked once on arriving home (Annie, 19 Nov): one Allow turns on all three switches; until she
// answers, nothing is sent.
test('the one-time ask: nothing is sent while it waits, and Allow turns on all three', async ({
  page,
}) => {
  const hits = await watchPostHog(page);
  await signIn(page, undefined, undefined, 'leave');
  const ask = page.getByRole('alertdialog', { name: 'Share how you use Robes?' });
  await expect(ask).toBeVisible();
  // Escape is not an answer.
  await page.keyboard.press('Escape');
  await expect(ask).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(hits, 'PostHog was contacted before consent').toEqual([]);
  await answerUsageAsk(page, 'Allow');
  expect(await (await page.request.get('/api/v1/me/consents')).json()).toMatchObject({
    analytics: true,
    recordings: true,
    look_sharing: true,
  });
  await expect.poll(() => hits.length).toBeGreaterThan(0);
  // Asked once: a reload finds no question, and each answer is its own switch.
  await page.goto('/you/privacy');
  await expect(page.getByRole('switch', { name: /Usage counts/ })).toBeVisible();
  await expect(ask).toHaveCount(0);
  for (const name of [/Usage counts/, /Screen recordings/, /^Share my looks/]) {
    await expect(page.getByRole('switch', { name })).toBeChecked();
  }
});

// Not now (signIn's answer) leaves every switch off; she can turn each on in You › Your data.
test('nothing reaches PostHog until she turns usage counts on, and it stops when she turns them off', async ({
  page,
}) => {
  const hits = await watchPostHog(page);
  const violations = watchCsp(page);
  await signIn(page);
  await photographedPiece(page, 'Cream long-sleeve t-shirt');
  // A full load settles to network idle (a client-side navigation doesn't report it reliably).
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /, Niall\.$/ })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(hits, 'PostHog was contacted before consent').toEqual([]);
  expect(await (await page.request.get('/api/v1/me/consents')).json()).toMatchObject({
    analytics: false,
    recordings: false,
    look_sharing: false,
  });

  await page.goto('/you/privacy');
  const usage = page.getByRole('switch', { name: /Usage counts/ });
  await expect(usage).not.toBeChecked();
  await usage.check();
  await expect(page.getByRole('status')).toHaveText('Saved.');
  await expect.poll(() => hits.length).toBeGreaterThan(0);
  expect(await (await page.request.get('/api/v1/me/consents')).json()).toMatchObject({
    analytics: true,
    replay: null,
    recordings: false,
  });

  await usage.uncheck();
  await expect(page.getByRole('status')).toHaveText('Saved.');
  await expect(page.getByRole('switch', { name: /Screen recordings/ })).toBeDisabled();

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /, Niall\.$/ })).toBeVisible();
  await page.waitForLoadState('networkidle');
  const afterWithdrawal = hits.length;
  await page.reload();
  await page.waitForLoadState('networkidle');
  expect(hits.length, 'PostHog was contacted after consent was withdrawn').toBe(afterWithdrawal);
  expect(violations).toEqual([]);
});

test.describe('product events', () => {
  // posthog-js drops a headless, automated browser's events as a bot's (its user agent, its
  // userAgentData brands and navigator.webdriver); this browser reads as a person's.
  test.use({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
  });
  test.beforeEach(({ page }) =>
    page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      Object.defineProperty(navigator, 'userAgentData', { get: () => undefined });
    }),
  );

  test('after consent, product events carry the catalogue props; before it, nothing is sent', async ({
    page,
  }) => {
    // Sign-in, two looks styled and saved and a draft dressed from words, each step with its own
    // wait: more than the default 30 s under CI load, which cut the last poll short.
    test.setTimeout(120_000);
    const { hits, events } = await watchEvents(page);
    await signIn(page);
    // Not now: the whole flow sends nothing.
    await saveALook(page, 'Navy blazer');
    await page.waitForLoadState('networkidle');
    expect(hits, 'PostHog was contacted before consent').toEqual([]);

    const res = await page.request.post('/api/v1/me/consents', {
      data: { source: 'web', consents: { analytics: true } },
    });
    expect(res.ok()).toBe(true);
    await page.reload();
    // A second piece, so the picker never shows two of the same name.
    await saveALook(page, 'Camel coat');
    const sent = (name: string) => events.filter((e) => e.event === name).map((e) => e.properties);
    await expect.poll(() => sent('look_created').length, { timeout: 20_000 }).toBe(1);
    expect(sent('look_created')[0]).toMatchObject({
      from: 'suggested',
      pieces: expect.any(Number),
      proposed: expect.any(Number),
      anchored: true,
    });
    await expect.poll(() => sent('look_pinned').length, { timeout: 20_000 }).toBe(1);
    expect(sent('look_pinned')[0]).toMatchObject({ offset_from_today: 0 });
    // Her words for a look, from New look with no day: the prompt box says so (enums only).
    await page.goto('/looks/draft/new');
    // A full load starts PostHog afresh, and an event tracked before it has started is dropped:
    // send her words only once this page's view has gone out. (The draft then takes its own
    // address by history.replaceState, so nothing unloads the page before the event is sent.)
    const viewed = () =>
      sent('$pageview').some((p) => String(p.$current_url).endsWith('/looks/draft/new'));
    await expect.poll(viewed, { timeout: 20_000 }).toBe(true);
    await page.getByTestId('draft-prompt').fill('Dinner with friends');
    await page.getByTestId('prompt-send').click();
    await expect(page).toHaveURL(/\/looks\/draft\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await expect.poll(() => sent('prompt_submitted').length, { timeout: 20_000 }).toBe(1);
    expect(sent('prompt_submitted')[0]).toMatchObject({
      surface: 'create',
      intent: 'words',
      scope: 'none',
      ok: true,
    });
    // Ids, counts and enums only: never a piece's name or her words (PostHog's own $ fields aside).
    const ours = events
      .filter((e) => !e.event.startsWith('$'))
      .map((e) => Object.entries(e.properties).filter(([k]) => !k.startsWith('$')));
    expect(JSON.stringify(ours)).not.toMatch(/navy blazer|camel coat|dinner with friends/i);
  });
});
