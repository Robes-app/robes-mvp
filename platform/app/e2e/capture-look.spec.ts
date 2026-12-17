import { fileURLToPath } from 'node:url';
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { agreeToAi, answerAiAsk, declineConsent, isolateClientIp, signIn } from './helpers';

// Capture a look (Capture PRD 1c, 10 Nov 2026; canvas frame 1c). The offline fake reads the
// fixture as a cream tee and black leggings she doesn't own, and white running shoes matched to
// the pair she has. The test browser has no camera, which is the PRD's "camera denied" path: her
// photos still work.
const PHOTO_PATH = fileURLToPath(new URL('./fixtures/photo.jpg', import.meta.url));

test.beforeEach(async ({ context }) => isolateClientIp(context));

// The look's model renders asked for on this page.
function drawsOf(page: Page): string[] {
  const draws: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && /\/api\/v1\/looks\/[^/]+\/render$/.test(req.url())) {
      draws.push(req.url());
    }
  });
  return draws;
}

async function ownShoes(api: APIRequestContext): Promise<string> {
  const res = await api.post('/api/v1/wardrobe/items', {
    data: { label: 'White running shoes', categoryL2: 'Trainers', categoryL3: 'Running shoe' },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

test('capture → use photo → save: the look is in the Lookbook and on today, nothing typed', async ({
  page,
}) => {
  await signIn(page);
  await declineConsent(page);
  // A photograph whose pieces she never finds is never drawn on her model (D1, 26 Nov).
  const draws = drawsOf(page);

  // Her first photo: the yes to Gemini comes before the camera opens (App Store 5.1.2(i)).
  await page
    .getByTestId('add-page')
    .getByRole('button', { name: 'Photograph a look for today' })
    .click();
  await expect(page.getByTestId('capture-camera')).toHaveCount(0);
  await answerAiAsk(page);
  const camera = page.getByTestId('capture-camera');
  await expect(camera.getByText('Step back from the mirror · Head to toe')).toBeVisible();
  // Camera denied: the line says how to allow it, and her photos are a tap away.
  await expect(camera.getByRole('alert')).toContainText('Allow the camera');
  await expect(camera.getByRole('button', { name: 'Take photo' })).toBeDisabled();
  await page.getByTestId('capture-photos-input').setInputFiles(PHOTO_PATH);

  const review = page.getByTestId('capture-review');
  await expect(review.getByText('Whole outfit in frame?')).toBeVisible();
  // A photo from her library is shown whole, never cropped to the screen (a tester, 12 Dec).
  await expect(review.getByTestId('capture-still')).toHaveCSS('object-fit', 'contain');
  // Retake and Back both return to the viewfinder.
  await review.getByRole('button', { name: 'Retake' }).click();
  await expect(camera).toBeVisible();
  await page.getByTestId('capture-photos-input').setInputFiles(PHOTO_PATH);
  await review.getByRole('button', { name: 'Use photo' }).click();

  await expect(page).toHaveURL(/\/looks\/draft\/[0-9a-f-]{36}\?day=/, { timeout: 20_000 });
  const drawer = page.getByTestId('draft-look');
  const rack = drawer.getByTestId('capture-rack');
  await expect(rack).toHaveAttribute('data-stage', 'ask');
  await expect(rack.getByRole('button', { name: 'Find the pieces' })).toBeVisible();
  // A draft from her photograph is the photograph and its rack: no prompt box, no send.
  await expect(drawer.getByTestId('draft-prompt')).toHaveCount(0);
  await expect(drawer.getByTestId('prompt-send')).toHaveCount(0);

  // The card is optional from the start (Edit look redesign 01): no Skip; Save stands ready.
  await expect(rack.getByText('Optional · you can do this later')).toBeVisible();
  await expect(rack.getByRole('button', { name: 'Skip, keep just the photo' })).toHaveCount(0);
  await expect(drawer.getByTestId('draft-done')).toHaveAttribute('aria-disabled', 'false');
  await drawer.getByTestId('draft-done').click();

  await expect(page).toHaveURL(/\/\?day=.*&saved=/, { timeout: 15_000 });
  const id = new URL(page.url()).searchParams.get('saved');
  const look = await (await page.request.get(`/api/v1/looks/${id}`)).json();
  expect(look).toMatchObject({ status: 'saved', source: 'capture', record: 'photo', pieces: [] });
  expect(look.photo).not.toBeNull();
  expect(look.pinnedOn).toHaveLength(1);
  expect(draws).toHaveLength(0);
  // The Lookbook holds it.
  const saved = await (await page.request.get('/api/v1/looks?status=saved')).json();
  expect(saved.items.map((l: { id: string }) => l.id)).toContain(id);
});

test('the rack: find the pieces, match in one tap, add one, remove one, save with one unfiled', async ({
  page,
}) => {
  await signIn(page);
  // Seeded before the reload, so the page reads her yes (her first photo's ask is walked above).
  await agreeToAi(page.request);
  await declineConsent(page);
  const shoes = await ownShoes(page.request);

  await page
    .getByTestId('add-page')
    .getByRole('button', { name: 'Photograph a look for today' })
    .click();
  await page.getByTestId('capture-photos-input').setInputFiles(PHOTO_PATH);
  await page.getByTestId('capture-review').getByRole('button', { name: 'Use photo' }).click();
  await expect(page).toHaveURL(/\/looks\/draft\/[0-9a-f-]{36}\?day=/, { timeout: 20_000 });
  const drawer = page.getByTestId('draft-look');
  const rack = drawer.getByTestId('capture-rack');

  const draws = drawsOf(page);
  await rack.getByRole('button', { name: 'Find the pieces' }).click();
  const found = rack.locator('[data-testid^="capture-row-"]');
  await expect(found).toHaveCount(3, { timeout: 30_000 });
  // Nothing is drawn until she taps Dress your model; then her model wears every piece, nothing
  // filed (D1, 26 Nov; Edit look redesign, 1 Dec).
  await page.waitForTimeout(1500);
  expect(draws.length).toBe(0);
  await drawer.getByTestId('model-pill-dress').click();
  await expect.poll(() => draws.length).toBe(1);
  await expect(rack).toHaveAttribute('data-stage', 'rack');
  await expect(drawer.getByTestId('draft-done')).toHaveAttribute('aria-disabled', 'false');
  // Each found row: From your photo and its one hanger +; the shoes look like hers (Edit look
  // redesign, 1 Dec).
  await expect(found.nth(0)).toContainText('From your photo');
  await expect(found.nth(2)).toContainText('Looks like your');
  await expect(found.nth(2)).toContainText('White running shoes');

  // The tick on Looks like your… files the row as her piece: it opens the piece.
  await found.nth(2).getByRole('button', { name: 'Yes, this is my White running shoes' }).click();
  await expect(rack.getByRole('link', { name: 'Open White running shoes' })).toBeVisible();
  await expect(found).toHaveCount(2);

  // × on hover takes a row off the look; Undo in the toast puts it back.
  await found.nth(0).hover();
  await found
    .nth(0)
    .getByRole('button', { name: /^Remove / })
    .click();
  await expect(found).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(found).toHaveCount(2);

  // The hanger + opens the found-piece sheet (03a); Add to wardrobe files it at once.
  await found
    .nth(1)
    .getByRole('button', { name: /: add or swap$/ })
    .click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: 'Swap for one of mine' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Add to wardrobe' }).click();
  await expect(page.getByText('Added to your wardrobe').first()).toBeVisible();
  await expect(found).toHaveCount(1);
  const wardrobe = await (await page.request.get('/api/v1/wardrobe/items')).json();
  expect(wardrobe.items).toHaveLength(2);
  expect(wardrobe.items.map((p: { id: string }) => p.id)).toContain(shoes);

  // Save with the tee still unfiled: it stays on the look as a suggestion, never in her wardrobe
  // or on her wishlist.
  await drawer.getByTestId('draft-done').click();
  await expect(page).toHaveURL(/\/\?day=.*&saved=/, { timeout: 15_000 });
  const id = new URL(page.url()).searchParams.get('saved');
  const look = await (await page.request.get(`/api/v1/looks/${id}`)).json();
  expect(look).toMatchObject({ status: 'saved', source: 'capture', composedByRobes: false });
  expect(look.pieces).toHaveLength(2);
  expect(look.proposals).toHaveLength(1);
  expect(look.proposals[0].capture).toMatchObject({ index: 0 });
  expect(Object.keys(look.captureImages)).toEqual([look.proposals[0].key]);
  expect((await (await page.request.get('/api/v1/wardrobe/items')).json()).items).toHaveLength(2);
  expect((await (await page.request.get('/api/v1/wishlist/items')).json()).items).toHaveLength(0);
});

// Liberty, 17 Dec: a look saved straight from her photos (onboarding's Saved looks) had no Dress
// your model, and filing its found pieces raised Update look, which redrew it behind her photo.
test('a saved look from her photo: filing raises no Update look, Dress your model draws her once', async ({
  page,
}) => {
  await signIn(page);
  const api = page.request;
  await agreeToAi(api);
  const { readFileSync } = await import('node:fs');
  const photo = readFileSync(PHOTO_PATH);
  const upload = await api.post('/api/v1/uploads', {
    data: { kind: 'look_photo', contentType: 'image/jpeg', bytes: photo.length },
  });
  const { assetId, upload: put } = await upload.json();
  expect((await fetch(put.url, { method: 'PUT', headers: put.headers, body: photo })).ok).toBe(
    true,
  );
  expect((await api.post(`/api/v1/uploads/${assetId}/complete`)).ok()).toBe(true);
  // As the onboarding saves it: one look per photo, saved at once.
  const created = await api.post('/api/v1/looks', {
    data: { status: 'saved', pieces: [], photoAssetId: assetId },
  });
  expect(created.status()).toBe(201);
  const look = await created.json();
  expect(look).toMatchObject({ status: 'saved', source: 'capture', record: 'photo' });

  await page.goto(`/look/${look.id}`);
  const rack = page.getByTestId('capture-rack');
  const draws = drawsOf(page);
  await rack.getByRole('button', { name: 'Find the pieces' }).click();
  // On a saved look the found pieces join its own rack.
  const tee = page.getByRole('button', { name: 'Cream long-sleeve t-shirt: add or swap' });
  await expect(tee).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('model-pill-dress')).toBeVisible();

  // Add to wardrobe files it at once: written to the look, and Schedule look stays.
  await tee.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add to wardrobe' }).click();
  await expect(page.getByText('Added to your wardrobe').first()).toBeVisible();
  await expect
    .poll(async () => (await (await api.get(`/api/v1/looks/${look.id}`)).json()).pieces.length)
    .toBe(1);
  await expect(page.getByTestId('schedule-look')).toBeVisible();
  await expect(page.getByTestId('update-look')).toHaveCount(0);
  expect(draws.length).toBe(0);

  // Dress your model draws her once, and her model becomes the look's record.
  await page.getByTestId('model-pill-dress').click();
  await expect.poll(() => draws.length).toBe(1);
  await expect
    .poll(async () => (await (await api.get(`/api/v1/looks/${look.id}`)).json()).record)
    .toBe('model');
});

test('a draft from a photograph she never touched closes without a question and keeps her photo', async ({
  page,
}) => {
  await signIn(page);
  // Seeded before the reload, so the page reads her yes (her first photo's ask is walked above).
  await agreeToAi(page.request);
  await declineConsent(page);
  await page
    .getByTestId('add-page')
    .getByRole('button', { name: 'Photograph a look for today' })
    .click();
  // Close on the viewfinder: back on Home, nothing made.
  await page.getByTestId('capture-close').click();
  await expect(page.getByTestId('capture-camera')).toHaveCount(0);
  expect((await (await page.request.get('/api/v1/looks?status=draft')).json()).items).toEqual([]);

  await page
    .getByTestId('add-page')
    .getByRole('button', { name: 'Photograph a look for today' })
    .click();
  await page.getByTestId('capture-photos-input').setInputFiles(PHOTO_PATH);
  await page.getByTestId('capture-review').getByRole('button', { name: 'Use photo' }).click();
  await expect(page).toHaveURL(/\/looks\/draft\/[0-9a-f-]{36}\?day=/, { timeout: 20_000 });
  await page.getByTestId('draft-look').getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByTestId('draft-look')).toHaveCount(0);
  // She can leave at any time and the look keeps her photo (Edit look redesign 01, 1 Dec).
  await expect
    .poll(
      async () =>
        (await (await page.request.get('/api/v1/looks?status=draft')).json()).items.length,
    )
    .toBe(1);
});

test('a draft from her photograph, its read and its pieces are hers alone', async ({
  page,
  browser,
}) => {
  await signIn(page);
  const api = page.request;
  await agreeToAi(api);
  const { readFileSync } = await import('node:fs');
  const photo = readFileSync(PHOTO_PATH);
  const upload = await api.post('/api/v1/uploads', {
    data: { kind: 'look_photo', contentType: 'image/jpeg', bytes: photo.length },
  });
  const { assetId, upload: put } = await upload.json();
  expect((await fetch(put.url, { method: 'PUT', headers: put.headers, body: photo })).ok).toBe(
    true,
  );
  expect((await api.post(`/api/v1/uploads/${assetId}/complete`)).ok()).toBe(true);

  const created = await api.post('/api/v1/looks', {
    data: { status: 'draft', pieces: [], photoAssetId: assetId },
  });
  expect(created.status()).toBe(201);
  const look = await created.json();
  expect(look).toMatchObject({ status: 'draft', source: 'capture', record: 'photo' });
  expect(look.images).toHaveLength(1);

  const start = await api.post(`/api/v1/looks/${look.id}/pieces/find`, { data: {} });
  expect(start.status()).toBe(202);
  const { jobId } = await start.json();
  await expect
    .poll(async () => (await (await api.get(`/api/v1/jobs/${jobId}`)).json()).status, {
      timeout: 30_000,
    })
    .toBe('succeeded');

  // One piece files once, by itself; asking again returns the same piece.
  const pieceUrl = `/api/v1/wardrobe/photo-reads/${jobId}/pieces`;
  const first = await api.post(pieceUrl, { data: { index: 1, edits: { label: 'Gym leggings' } } });
  expect(first.status()).toBe(200);
  const again = await api.post(pieceUrl, { data: { index: 1 } });
  expect((await again.json()).id).toBe((await first.json()).id);
  expect((await (await api.get('/api/v1/wardrobe/items')).json()).items).toHaveLength(1);
  expect((await api.post(pieceUrl, { data: { index: 7 } })).status()).toBe(404);

  // Her read's crops, each by its piece, signed for her (B2: a saved look's found rows need them
  // before Update look).
  const cropsUrl = `/api/v1/wardrobe/photo-reads/${jobId}/crops`;
  const crops = await api.get(cropsUrl);
  expect(crops.status()).toBe(200);
  const { crops: list } = await crops.json();
  expect(list.map((c: { index: number }) => c.index)).toEqual([0, 1, 2]);

  // Another account can make nothing of her photograph, her look or her read.
  const other = await browser.newPage();
  await signIn(other);
  expect(
    (
      await other.request.post('/api/v1/looks', {
        data: { status: 'draft', pieces: [], photoAssetId: assetId },
      })
    ).status(),
  ).toBe(404);
  expect(
    (await other.request.post(`/api/v1/looks/${look.id}/pieces/find`, { data: {} })).status(),
  ).toBe(404);
  expect((await other.request.post(pieceUrl, { data: { index: 0 } })).status()).toBe(404);
  expect((await other.request.get(cropsUrl)).status()).toBe(404);
  await other.close();
});
