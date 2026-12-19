import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type APIRequestContext, type BrowserContext, expect, type Page } from '@playwright/test';
import { E2E_DATABASE_URL } from './env';
import { latestCodeFor } from './mailpit';

// OTP requests are rate limited per IP (3/min), so each test looks like its own client.
export async function isolateClientIp(context: BrowserContext): Promise<void> {
  const octet = (): number => Math.floor(Math.random() * 250);
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${octet()}.${octet()}.${octet()}` });
}

export function uniqueEmail(tag = 'e2e'): string {
  return `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.dev`;
}

export const PHOTO = fileURLToPath(new URL('./fixtures/photo.jpg', import.meta.url));

// The one-time "Share how you use Robes?" that opens on arriving home; one answer sets all three
// switches (Annie, 19 Nov). Answered before anything else, since it covers the page.
export async function answerUsageAsk(page: Page, answer: 'Allow' | 'Not now'): Promise<void> {
  const ask = page.getByRole('alertdialog', { name: 'Share how you use Robes?' });
  await expect(ask).toBeVisible();
  // The ask closes on the tap, before her answer is saved: wait for the save itself, so a read of
  // her consents straight after never races it.
  const saved = page.waitForResponse(
    (res) =>
      res.request().method() === 'POST' && new URL(res.url()).pathname === '/api/v1/me/consents',
  );
  await ask.getByRole('button', { name: answer }).click();
  expect((await saved).ok(), 'her answer was not saved').toBe(true);
  await expect(ask).toBeHidden();
}

export type UsageAnswer = 'Allow' | 'Not now' | 'leave';

// Walks onboarding from the name (onboarding PRD, 17 Nov): name → identity → styles and brands
// left empty → each capture step skipped; lands home and answers the usage ask (Not now unless
// told otherwise; 'leave' leaves it open).
export async function completeOnboarding(
  page: Page,
  firstName = 'Niall',
  usage: UsageAnswer = 'Not now',
): Promise<void> {
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel('First name').fill(firstName);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'How do you identify?' })).toBeVisible();
  await page.getByRole('radio', { name: 'Woman' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  for (const title of ['Which styles feel like you?', 'Any favourite brands?']) {
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
  }
  for (const [title, skip] of [
    ['Saved looks on your phone?', 'Add to Lookbook, later'],
    ['The pieces you love most.', 'Add to Wardrobe, later'],
    ['Capture what you’re wearing now.', 'Capture later'],
  ] as const) {
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await page.getByRole('button', { name: skip }).click();
  }
  if (usage === 'leave') return;
  await answerUsageAsk(page, usage);
  await expect(page.getByRole('heading', { name: new RegExp(`, ${firstName}\\.$`) })).toBeVisible();
}

// Signs up a fresh user with an emailed code and completes onboarding; lands home.
export async function signIn(
  page: Page,
  email = uniqueEmail(),
  firstName = 'Niall',
  usage: UsageAnswer = 'Not now',
): Promise<string> {
  await page.goto('/auth/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email.' })).toBeVisible();

  await page.getByLabel('Code').fill(await latestCodeFor(email));
  await page.getByRole('button', { name: 'Continue' }).click();
  await completeOnboarding(page, firstName, usage);
  return email;
}

const BYTES = readFileSync(PHOTO);

// Her yes to Google Gemini reading her photos and receipts (`ai_processing`; App Store 5.1.2(i)),
// which every upload but the twin's waits on. Specs that send a photo through the API say it here;
// the photo doors' own ask is walked in photo-pieces.spec.ts and looks-saved-ui.spec.ts.
export async function agreeToAi(api: APIRequestContext): Promise<void> {
  const res = await api.post('/api/v1/me/consents', {
    data: { source: 'web', consents: { ai_processing: true } },
  });
  expect(res.ok(), 'her yes to Gemini was not saved').toBe(true);
}

// The ask a photo door shows before her first photo while her yes to Gemini is not on her account:
// she ticks the box herself, then Agree, and the door opens.
export async function answerAiAsk(page: Page): Promise<void> {
  const ask = page.getByTestId('ai-consent');
  await expect(ask).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Agree' })).toBeDisabled();
  await ask.getByRole('checkbox', { name: /Google Gemini/ }).check();
  await ask.getByRole('button', { name: 'Agree' }).click();
  await expect(ask).toBeHidden();
}

// A photographed piece filed straight through the API.
export async function photographedPiece(page: Page, label: string): Promise<string> {
  const api = page.request;
  await agreeToAi(api);
  const { assetId, upload } = await (
    await api.post('/api/v1/uploads', {
      data: { kind: 'wardrobe', contentType: 'image/jpeg', bytes: BYTES.length },
    })
  ).json();
  await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: BYTES });
  expect((await api.post(`/api/v1/uploads/${assetId}/complete`)).ok()).toBe(true);
  const piece = await (
    await api.post('/api/v1/wardrobe/items', { data: { label, imageAssetId: assetId } })
  ).json();
  return piece.id;
}

// A photographed piece styled three ways: the deck opens on its looks.
export async function styledPiece(page: Page, label = 'Cream long-sleeve t-shirt'): Promise<void> {
  const pieceId = await photographedPiece(page, label);
  const res = await page.request.post('/api/v1/looks/generate', {
    data: { anchor: { type: 'piece', pieceId } },
  });
  expect(res.ok()).toBe(true);
  const { jobId } = await res.json();
  await page.goto(`/looks/style/${jobId}?from=home`);
}

// Zero serious/critical axe violations (ux-opportunities.md §4.4).
// Scans the settled page: data loaded and no transition mid-way, so colour contrast is measured
// on final colours rather than a skeleton or a fading element.
export async function seriousViolations(page: Page): Promise<string[]> {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForLoadState('networkidle');
  // A soft navigation (a tab's ?tab=) re-renders the streamed metadata and can leave the page
  // without its <title> for a moment; wait for it, so a page that never gets one still fails.
  await expect.poll(() => page.title()).not.toBe('');
  // Infinite animations (loading pulses) never finish, so the wait is capped.
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
      new Promise((resolve) => setTimeout(resolve, 2_000)),
    ]),
  );
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

// Answers analytics consent through the API (signIn has already said Not now to the ask; this
// keeps the answer explicit where a spec depends on it).
export async function declineConsent(page: Page): Promise<void> {
  const res = await page.request.post('/api/v1/me/consents', {
    data: { source: 'web', consents: { analytics: false } },
  });
  expect(res.ok()).toBe(true);
  await page.reload();
}

const PLATFORM = fileURLToPath(new URL('../..', import.meta.url));

// The documented way to make someone an admin locally (docs/DEVELOPING.md → Admin), against the
// e2e server's database (app/.env.local may name another one).
export function grantAdmin(email: string, role: 'admin' | 'stylist' = 'admin'): void {
  execFileSync('pnpm', ['--filter', '@robes/db', 'admin:grant', email, role], {
    cwd: PLATFORM,
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
  });
}

// A browser crash is minified; the code around its first frame names the culprit.
export async function explainError(page: Page, err: Error): Promise<string> {
  const frame = /(https?:\/\/[^\s)]+\.js):(\d+):(\d+)/.exec(err.stack ?? '');
  if (!frame) return `${err.message} (no frame)`;
  const [, url, line, col] = frame;
  try {
    const text = await (await page.request.get(url as string)).text();
    const row = text.split('\n')[Number(line) - 1] ?? '';
    const at = Number(col);
    return `${err.message} @ ${url}:${line}:${col} … ${row.slice(Math.max(0, at - 260), at + 140)}`;
  } catch {
    return `${err.message} @ ${url}:${line}:${col} (chunk unreadable)`;
  }
}
