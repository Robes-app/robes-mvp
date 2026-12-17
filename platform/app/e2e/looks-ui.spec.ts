import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import {
  agreeToAi,
  declineConsent,
  explainError,
  isolateClientIp,
  seriousViolations,
  signIn,
  styledPiece,
  uniqueEmail,
} from './helpers';

// Look states on the web (legacy beta 2026-10-06 → 10-13): a styling job lands on the keep-or-
// pass deck; a suggestion is saved from its page or its menu; the look prompt edits a draft.
test.beforeEach(({ context }) => isolateClientIp(context));

const PHOTO = fileURLToPath(new URL('./fixtures/photo.jpg', import.meta.url));

async function deckLive(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: /three ways\.$/ })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByTestId(/^deck-card-/)).toBeVisible({ timeout: 30_000 });
}

test('a styled piece lands on the deck: keep, pass with Undo, then See Suggested', async ({
  page,
}) => {
  await signIn(page, uniqueEmail('e2e-onb'));
  await declineConsent(page);
  await styledPiece(page);
  await expect(page.getByText('From your prompt').or(page.getByText(/^Around your/))).toBeVisible({
    timeout: 30_000,
  });
  await deckLive(page);
  expect(await seriousViolations(page), 'the deck').toEqual([]);

  const first = (await page.getByTestId(/^deck-card-/).getAttribute('aria-label')) ?? '';
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await expect(page.getByTestId(/^deck-card-/)).not.toHaveAttribute('aria-label', first);
  const second = (await page.getByTestId(/^deck-card-/).getAttribute('aria-label')) ?? '';
  await page.getByRole('button', { name: 'Pass', exact: true }).click();
  await expect(page.getByText('Passed', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  // Undo puts the card back on top.
  await expect(page.getByTestId(/^deck-card-/)).toHaveAttribute('aria-label', second);
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await page.getByRole('button', { name: 'Pass', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Two suggested looks kept.' })).toBeVisible();

  await page.getByRole('link', { name: 'See Suggested' }).click();
  await expect(page).toHaveURL(/\/looks\?tab=suggested$/);
  const grid = page.getByRole('list', { name: 'Suggested' });
  await expect(grid.getByRole('link', { name: first })).toBeVisible();
  await expect(grid.getByRole('link', { name: second })).toBeVisible();
  expect(await grid.getByRole('link').count()).toBeGreaterThanOrEqual(2);
  expect(await seriousViolations(page), 'Suggested').toEqual([]);
});

test('a suggestion is its saved look’s page: Save look keeps it; another is saved from its menu', async ({
  page,
}) => {
  await signIn(page);
  await agreeToAi(page.request);
  await declineConsent(page);
  const piece = await (
    await page.request.post('/api/v1/wardrobe/items', { data: { label: 'Navy blazer' } })
  ).json();
  expect(piece.id).toBeTruthy();
  // Create › Style a piece: the piece picked from her wardrobe, styled three ways around it (the
  // piece page carries no styling buttons since canvas 3b, Annie 9 Nov).
  await page.goto('/looks/style');
  await page.getByRole('button', { name: 'Navy blazer' }).click();
  await page.getByRole('button', { name: 'Style it' }).click();
  await expect(page).toHaveURL(/\/looks\/style\/[0-9a-f-]{36}$/);
  await expect(page.getByText('Around your navy blazer')).toBeVisible({ timeout: 30_000 });
  await deckLive(page);

  // A tap opens the look: the saved look's anatomy, signed by Robes (design "Suggested looks" 03).
  await page.getByTestId(/^deck-card-/).click();
  await expect(page).toHaveURL(/\/look\/[0-9a-f-]{36}$/);
  await expect(page.getByText('Suggested by Robes', { exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Pieces' })).toBeVisible();
  // How was this look? stays on a suggestion (Annie, 24 Nov).
  await expect(page.getByText('How was this look?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Schedule look' })).toHaveCount(0);
  expect(await seriousViolations(page), 'a suggested look').toEqual([]);
  await page.getByRole('button', { name: 'Save look' }).click();
  // Saved, she is back where she found it, and the toast says so.
  await expect(page.getByText('Saved to your lookbook.', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/looks\/style\/[0-9a-f-]{36}$/);

  // The piece page shows the rest of the set; a right click (a long press on a phone) on one
  // offers Save look and Delete look.
  await page.goto(`/piece/${piece.id}`);
  const rail = page.getByTestId('suggested-rail');
  await expect(rail.getByRole('link').first()).toBeVisible();
  await rail.getByRole('link').first().click({ button: 'right' });
  await page.getByTestId('suggested-menu-save').click();
  await expect(page.getByText('Saved to your lookbook.', { exact: true }).first()).toBeVisible();
  await page.goto('/looks');
  await expect(page.getByRole('list', { name: 'Saved' }).getByRole('link')).toHaveCount(2);
});

test('a new look is a draft; the look prompt swaps a piece and names what it replaced', async ({
  page,
}) => {
  // Two asks, each a job: more than the default budget.
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 400));
  });
  page.on('pageerror', (err) => {
    void explainError(page, err).then((text) => errors.push(`pageerror: ${text}`));
  });
  await signIn(page);
  await agreeToAi(page.request);
  await declineConsent(page);
  for (const label of ['White wide-leg trouser', 'Dark straight jean']) {
    await page.request.post('/api/v1/wardrobe/items', { data: { label, categoryL2: 'Trousers' } });
  }
  await page.goto('/looks/new');
  // The old address lands on the draft (D14): her model in its base layer and the add slot; no
  // name field (D16: the name is the Caption in Details).
  await expect(page).toHaveURL(/\/looks\/draft\/new$/);
  await expect(page.getByLabel('Name this look')).toHaveCount(0);
  // Details opens before a piece hangs: the form, empty and ready to fill (sheet taps brief).
  await page.getByRole('tab', { name: 'Details' }).click();
  await expect(page.getByTestId('look-details')).toBeVisible();
  await expect(page.getByText('Add a caption')).toBeVisible();
  await page.getByRole('tab', { name: 'Pieces' }).click();
  // The Rack card opens the piece picker (PRD rev 3 §4.6); Add 1 piece makes the draft.
  await page.getByRole('button', { name: 'Pick from your wardrobe' }).click();
  const picker = page.getByTestId('piece-picker');
  await picker.getByRole('button', { name: 'Include White wide-leg trouser' }).click();
  await picker.getByRole('button', { name: 'Add 1 piece' }).click();
  await expect(page).toHaveURL(/\/looks\/draft\/[0-9a-f-]{36}$/);
  // The draft carries on in the same drawer: the piece on the rack, the model dressed in it and,
  // built by hand, the prompt resting as its sparkle so the bar never covers the rack (Annie,
  // 18 Nov); one tap opens the bar.
  await expect(page.getByText('Draft look')).toBeVisible();
  await expect(page.getByRole('list', { name: 'The rack · 1 piece' })).toBeVisible();
  await page.getByTestId('prompt-spark').click();
  await expect(page.getByTestId('prompt-dock')).toHaveAttribute('data-state', 'bar');
  // Her words go through the look prompt (plan 2026-11-03) and the picture follows (D14).
  const field = page.getByTestId('draft-prompt');
  await field.fill('swap the trouser for the dark straight jean');
  await field.press('Enter');
  // The change is seen on the rack, never told (redline 14 Nov): Robes only asks, its own question
  // about the change it made (kept over the fixed list, Annie 18 Nov).
  await expect(page.getByText(/^How does (it|the change) look/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Done.', { exact: false })).toHaveCount(0);
  // A row Robes swapped carries the swapped card's second line, with Undo (Annie, 1 Dec).
  await expect(page.getByTestId('swapped-for')).toContainText('White wide-leg trouser');
  await expect(
    page.getByRole('button', { name: 'Undo: put White wide-leg trouser back' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Dark straight jean' })).toBeVisible();

  // The send leaves the bar where it was, the look live above it: Robes' question and the field
  // (docked prompt PRD K7), no scrim.
  await expect(page.getByTestId('prompt-scrim')).toHaveCount(0);
  await expect(field).toBeVisible();
  // A rule waits under Robes noticed; it changes nothing. The bar shows Robes' latest line, and
  // its grabber opens the thread over the dimmed look (K8).
  await field.fill("I don't wear double denim");
  await field.press('Enter');
  const noticed = 'Waiting under Robes noticed — keep it there and it becomes a rule.';
  await expect(page.getByTestId('prompt-pill-line')).toContainText(noticed, { timeout: 30_000 });
  await page.getByTestId('prompt-expand').click();
  await expect(page.getByTestId('prompt-scrim')).toBeVisible();
  const deadline = Date.now() + 30_000;
  let thread = '';
  while (Date.now() < deadline && !thread.includes(noticed)) {
    const threads = await page.getByTestId('adjust-thread').count();
    const text = threads ? await page.getByTestId('adjust-thread').textContent() : 'no thread';
    thread = `${text} · errors: ${errors.join(' | ')}`;
    await page.waitForTimeout(500);
  }
  expect(thread, thread).toContain(noticed);
  expect(await seriousViolations(page), 'a draft with its thread').toEqual([]);

  // The thread stands over the dimmed look until she folds it back to the bar; then the done disc
  // saves, and the saved look opens with the diary closed until Schedule look (20 Nov).
  await page.getByTestId('prompt-minimise').click();
  await expect(page.getByTestId('prompt-scrim')).toHaveCount(0);
  await page.getByTestId('draft-done').click();
  await expect(page.getByRole('button', { name: 'Schedule look' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText('Put in the diary', { exact: true })).toHaveCount(0);
  await page.goto('/looks');
  await expect(page.getByRole('list', { name: 'Saved' }).getByRole('link')).toHaveCount(1);
  // The Front Door's filter row stands on both tabs (PRD rev 3 §5.1); there is no sort.
  await expect(page.getByRole('button', { name: /^Sort/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Filter' })).toBeVisible();
  // Nothing suggested: one line, and the way back to Saved (design "Suggested looks" 08).
  await page.getByRole('tab', { name: 'Suggested' }).click();
  await expect(page.getByText('You’ve no suggested looks.')).toBeVisible();
  await page.getByRole('button', { name: 'Go to Saved' }).click();
  await expect(page).toHaveURL(/\/looks$/);
});

// An ask that fails (production, 28 Nov: an answer cut off mid-JSON) says so, and her words go
// back in the box so she need not type them again. Native twin: draft-look.test.tsx.
test('an ask that fails puts her words back in the box', async ({ page }) => {
  await signIn(page);
  await agreeToAi(page.request);
  await declineConsent(page);
  const api = page.request;
  const piece = await (
    await api.post('/api/v1/wardrobe/items', {
      data: { label: 'White wide-leg trouser', categoryL2: 'Trousers' },
    })
  ).json();
  const draft = await (
    await api.post('/api/v1/looks', { data: { status: 'draft', pieces: [{ pieceId: piece.id }] } })
  ).json();
  await page.route(`**/api/v1/looks/${draft.id}/ask`, (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'unavailable', message: 'unavailable' } }),
    }),
  );
  await page.goto(`/looks/draft/${draft.id}`);
  await page.getByTestId('prompt-spark').click();
  const field = page.getByTestId('draft-prompt');
  await field.fill('make it warmer');
  await field.press('Enter');
  await expect(
    page.getByText('Robes couldn’t read that just now. Try again.').first(),
  ).toBeVisible();
  await expect(field).toHaveValue('make it warmer');
});

// Onboarding skipped without the tick, then a look built by hand: Google Gemini draws it, so the
// ask comes first; closed, the look still saves, undrawn (Annie, 17 Dec 2026).
test('a hand-built look is drawn only on her yes, and saves without it', async ({ page }) => {
  await signIn(page);
  await declineConsent(page);
  const api = page.request;
  const piece = await (
    await api.post('/api/v1/wardrobe/items', { data: { label: 'Navy blazer' } })
  ).json();
  const draft = await (
    await api.post('/api/v1/looks', { data: { status: 'draft', pieces: [{ pieceId: piece.id }] } })
  ).json();
  const drawn: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/render')) drawn.push(r.url());
  });
  await page.goto(`/looks/draft/${draft.id}`);
  const ask = page.getByRole('heading', { name: 'Before your first look.' });
  await expect(ask).toBeVisible();
  await page.getByTestId('ai-consent').getByRole('button', { name: 'Close' }).click();
  await expect(ask).toBeHidden();
  await page.getByTestId('draft-done').click();
  await expect(page).not.toHaveURL(/\/looks\/draft\//);
  expect((await (await api.get(`/api/v1/looks/${draft.id}`)).json()).status).toBe('saved');
  expect(drawn).toEqual([]);
  // The wall behind the page.
  const refused = await api.post(`/api/v1/looks/${draft.id}/render`, { data: {} });
  expect(refused.status()).toBe(403);
});

test('the draft look at 390: her model, the piece picker, and the done disc', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await agreeToAi(page.request);
  await declineConsent(page);
  for (const [label, categoryL2] of [
    ['White wide-leg trouser', 'Trousers'],
    ['Cream silk shirt', 'Shirts & blouses'],
  ]) {
    await page.request.post('/api/v1/wardrobe/items', { data: { label, categoryL2 } });
  }
  await page.goto('/looks/draft/new');
  // A clean screen: no header, no tab bar — the drawer's own × closes it.
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(page.getByText('Draft look')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
  // Nothing to keep yet: the done disc waits.
  await expect(page.getByTestId('draft-done')).toHaveAttribute('aria-disabled', 'true');
  expect(await seriousViolations(page), 'an empty draft').toEqual([]);

  // The piece picker (Felix WardrobePicker): a search, one row of pills with counts (All leads),
  // Photograph one first, a tick on every piece, Add N pieces at the foot.
  await page.getByRole('button', { name: 'Pick from your wardrobe' }).click();
  const picker = page.getByTestId('piece-picker');
  await expect(picker.getByRole('button', { name: /^All/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(picker.getByRole('button', { name: 'Photograph one' })).toBeVisible();
  await expect(picker.getByText('Adds straight in')).toBeVisible();
  await expect(picker.getByRole('button', { name: 'Select pieces to add' })).toBeDisabled();
  await picker.getByRole('searchbox').fill('silk');
  await expect(picker.getByRole('button', { name: 'Include Cream silk shirt' })).toBeVisible();
  await expect(picker.getByRole('button', { name: 'Include White wide-leg trouser' })).toBeHidden();
  expect(await seriousViolations(page), 'the piece picker').toEqual([]);
  await picker.getByRole('button', { name: 'Include Cream silk shirt' }).click();
  await picker.getByRole('button', { name: 'Add 1 piece' }).click();

  // The first piece makes the draft; it carries on in the same drawer.
  await expect(page).toHaveURL(/\/looks\/draft\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('list', { name: 'The rack · 1 piece' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  // With a piece hanging, the Rack card under the list adds the next, as on an empty rack; a click
  // on a piece's name picks it, as its photograph does (sheet taps brief, 9 Dec).
  await page.getByRole('button', { name: 'Pick from your wardrobe' }).click();
  await picker.getByText('White wide-leg trouser', { exact: true }).click();
  await picker.getByRole('button', { name: 'Add 1 piece' }).click();
  await expect(page.getByRole('list', { name: 'The rack · 2 pieces' })).toBeVisible();
  await expect(page.getByText('Draft look')).toBeVisible();
  await expect(page.getByTestId('draft-done')).toHaveAttribute('aria-disabled', 'false');
  expect(await seriousViolations(page), 'a draft with two pieces').toEqual([]);
});

test('passing every card ends the deck: none kept, a way back', async ({ page }) => {
  await signIn(page);
  await agreeToAi(page.request);
  await declineConsent(page);
  await page.goto('/looks/style');
  await page.getByLabel('Or describe it').fill('silk scarf');
  await page.getByRole('button', { name: 'Style it' }).click();
  await deckLive(page);
  for (let i = 0; i < 3; i += 1) {
    await page.getByRole('button', { name: 'Pass', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: 'No suggested looks kept.' })).toBeVisible();
  await expect(page.getByTestId('deck-dressing')).toBeHidden();
  // The set refetches with no looks left; the end stays the end.
  await page.waitForTimeout(2_500);
  await expect(page.getByRole('heading', { name: 'No suggested looks kept.' })).toBeVisible();
});

test('the draft: a swap lands behind Undo, and her photograph joins its image stack', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  // Her yes to Gemini, seeded before the reload (the ask itself is walked in looks-saved-ui).
  await agreeToAi(page.request);
  await declineConsent(page);
  const api = page.request;
  const ids: string[] = [];
  for (const label of ['White wide-leg trouser', 'Dark straight jean']) {
    const res = await api.post('/api/v1/wardrobe/items', {
      data: { label, categoryL2: 'Trousers' },
    });
    ids.push((await res.json()).id);
  }
  // A wish she already has, so the picker's Wishlist holds it when it first loads.
  const wish = await (
    await api.post('/api/v1/wishlist/items', { data: { label: 'Silk scarf' } })
  ).json();
  const draft = await (
    await api.post('/api/v1/looks', { data: { status: 'draft', pieces: [{ pieceId: ids[0] }] } })
  ).json();
  const read = async () => (await api.get(`/api/v1/looks/${draft.id}`)).json();
  const pieces = async () =>
    ((await read()).pieces as { piece: { id: string } }[]).map((p) => p.piece.id);

  // The old address of a draft still opens it: the one DraftLook, on its page (D14).
  await page.goto(`/look/${draft.id}`);
  await expect(page.getByText('Draft look')).toBeVisible();
  // L10: the row's hanger (no pencil, Edit look redesign 1 Dec) opens the picker on the row; Swap
  // it in lands at once; Undo (6 s) puts it back.
  await page.getByRole('button', { name: 'Swap White wide-leg trouser' }).click();
  const picker = page.getByTestId('piece-picker');
  await picker.getByRole('button', { name: 'Include Dark straight jean' }).click();
  await picker.getByRole('button', { name: 'Swap it in' }).click();
  // The toast's text is also echoed in its screen-reader live region: check the first (visible) one.
  await expect(page.getByText('Dark straight jean is on the look.').first()).toBeVisible();
  await expect.poll(pieces).toEqual([ids[1]]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(pieces).toEqual([ids[0]]);

  // The wishlist is always in reach (Annie, 16 Nov): a swap can take a wish, which stands in the
  // row's place as a piece to find.
  await page.getByRole('button', { name: 'Swap White wide-leg trouser' }).click();
  await picker.getByRole('tab', { name: 'Wishlist' }).click();
  await picker.getByRole('button', { name: 'Include Silk scarf from your wishlist' }).click();
  await picker.getByRole('button', { name: 'Swap it in' }).click();
  await expect.poll(pieces).toEqual([]);
  await expect
    .poll(async () =>
      ((await read()).proposals as { wishlistItemId: string | null }[]).map(
        (p) => p.wishlistItemId,
      ),
    )
    .toEqual([wish.id]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(pieces).toEqual([ids[0]]);

  // D19, D20: the image stack opens the manager; Add a photo lands in the frame at once, and a
  // draft keeps it only as it is saved.
  await page.getByTestId('saved-look-stack').click();
  await expect(page.getByTestId('image-manager')).toBeVisible();
  await page.getByTestId('image-card-add').click();
  await page.getByTestId('capture-photos-input').setInputFiles(PHOTO);
  await page.getByTestId('capture-review').getByRole('button', { name: 'Add to look' }).click();
  await expect(page.getByTestId('image-card-added')).toBeInViewport({ timeout: 30_000 });
  await page.getByTestId('image-manager-done').click();
  await expect(page.getByText('Draft look')).toBeVisible();
  expect((await read()).images, 'held until the draft is saved').toEqual([]);
  expect(await seriousViolations(page), 'a draft with her photograph').toEqual([]);
});
