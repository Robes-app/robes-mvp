import { expect, type Page, test } from '@playwright/test';
import {
  agreeToAi,
  declineConsent,
  grantAdmin,
  isolateClientIp,
  seriousViolations,
  signIn,
  uniqueEmail,
} from './helpers';

// The styling workbench (plan 2026-12-10-stylist-first-looks, PR 5): a stylist reaches it and
// nothing else of /admin; a member reaches none of it.

const NO_ID = '00000000-0000-4000-8000-000000000000';
const STYLING_API: [string, string][] = [
  ['GET', '/api/v1/admin/styling/members'],
  ['POST', `/api/v1/admin/styling/${NO_ID}/claim`],
  ['GET', `/api/v1/admin/styling/${NO_ID}/style`],
  ['GET', `/api/v1/admin/styling/sets/${NO_ID}`],
  ['POST', `/api/v1/admin/styling/sets/${NO_ID}/abandon`],
  ['POST', `/api/v1/admin/styling/sets/${NO_ID}/send`],
  ['POST', `/api/v1/admin/styling/sets/${NO_ID}/looks`],
  ['POST', `/api/v1/admin/styling/sets/${NO_ID}/photos`],
  ['GET', `/api/v1/admin/styling/sets/${NO_ID}/photos/${NO_ID}`],
  ['POST', `/api/v1/admin/styling/sets/${NO_ID}/photos/${NO_ID}/complete`],
  ['POST', `/api/v1/admin/styling/sets/${NO_ID}/links`],
  ['GET', `/api/v1/admin/styling/sets/${NO_ID}/links/${NO_ID}`],
  ['PATCH', `/api/v1/admin/styling/looks/${NO_ID}`],
  ['POST', `/api/v1/admin/styling/looks/${NO_ID}/frame`],
];

const call = async (page: Page, method: string, url: string) =>
  (await page.request.fetch(url, { method, ...(method === 'GET' ? {} : { data: {} }) })).status();

test.beforeEach(async ({ context }) => isolateClientIp(context));

test('a member gets 403 from the styling API and 404 from its pages', async ({ page }) => {
  await signIn(page);
  for (const [method, url] of STYLING_API) expect(await call(page, method, url), url).toBe(403);
  expect((await page.goto('/admin/styling'))?.status()).toBe(404);
});

test('a stylist claims a member, reads her style, builds a look and draws it', async ({
  page,
  browser,
}) => {
  // The member: three pieces and her yes to Robes reading her photos.
  const her = await browser.newContext();
  await isolateClientIp(her);
  const herPage = await her.newPage();
  await signIn(herPage, uniqueEmail('styled'), 'Dee');
  await agreeToAi(herPage.request);
  for (const label of ['Camel wool coat', 'Straight dark jeans', 'Black loafers']) {
    expect((await herPage.request.post('/api/v1/wardrobe/items', { data: { label } })).ok()).toBe(
      true,
    );
  }
  await her.close();

  const email = await signIn(page, uniqueEmail('stylist'), 'Liberty');
  grantAdmin(email, 'stylist');
  await declineConsent(page);

  // Styling is all a stylist sees of /admin; the rest stays not found.
  await page.goto('/admin/styling');
  await expect(page.getByRole('navigation', { name: 'Admin' }).getByRole('link')).toHaveText([
    'Styling',
  ]);
  for (const url of ['/admin', '/admin/users', '/admin/audit']) {
    expect((await page.goto(url))?.status(), url).toBe(404);
  }
  expect((await page.request.get('/api/v1/admin/users')).status()).toBe(403);

  await page.goto('/admin/styling');
  await page.getByRole('button', { name: 'Style her: Dee' }).first().click();
  await expect(page).toHaveURL(/\/admin\/styling\/sets\//);
  await expect(page.getByRole('heading', { level: 1, name: 'Dee' })).toBeVisible();
  // Her style is folded at first; its header opens it.
  await expect(page.getByRole('region', { name: 'Style DNA' })).toBeHidden();
  await page.getByText('Her style', { exact: true }).click();
  await expect(page.getByRole('region', { name: 'Style DNA' })).toBeVisible();

  for (const label of ['Camel wool coat', 'Straight dark jeans', 'Black loafers']) {
    const saved = page.waitForResponse(
      (r) => r.url().includes('/admin/styling/looks/') && r.request().method() === 'PATCH',
    );
    await page.getByRole('button', { name: `${label}, look 1` }).click();
    expect((await saved).ok()).toBe(true);
  }
  const look = page.getByRole('region', { name: 'Look 1' });
  await look.getByLabel('Name').fill('Camel, sharpened');
  const named = page.waitForResponse((r) => r.url().includes('/admin/styling/looks/'));
  await look.getByLabel('Name').blur();
  expect((await named).ok()).toBe(true);
  await expect(look.getByText('Black loafers')).toBeVisible();
  // How a piece is worn, which the drawing follows (Liberty, 15 Dec 2026).
  await look.getByLabel('How Camel wool coat is worn').fill('Over the shoulders');
  const worn = page.waitForResponse(
    (r) => r.url().includes('/admin/styling/looks/') && r.request().method() === 'PATCH',
  );
  await look.getByLabel('How Camel wool coat is worn').blur();
  expect(Object.values((await (await worn).json()).styling)).toEqual(['Over the shoulders']);

  const drawn = page.waitForResponse((r) => r.url().endsWith('/frame'));
  await look.getByRole('button', { name: 'Draw on her' }).click();
  expect(await (await drawn).json()).toEqual({ status: 'pending' });

  // Working in Look 2 makes it the one her pieces go to (Annie, 11 Dec).
  const second = page.getByRole('region', { name: 'Look 2' });
  await second.getByLabel('Name').click();
  const added = page.waitForResponse(
    (r) => r.url().includes('/admin/styling/looks/') && r.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: 'Camel wool coat, look 2' }).click();
  expect((await added).ok()).toBe(true);
  await expect(second.getByText('Camel wool coat')).toBeVisible();

  // Another look, to keep styling her after a send (Annie, 15 Dec 2026).
  await page.getByRole('button', { name: 'Add a look' }).click();
  await expect(page.getByRole('region', { name: 'Look 4' })).toBeVisible();

  expect(await seriousViolations(page)).toEqual([]);
});
