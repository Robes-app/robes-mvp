import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type APIRequestContext, expect, test } from '@playwright/test';
import { agreeToAi, declineConsent, isolateClientIp, signIn } from './helpers';

const PHOTO = fileURLToPath(new URL('./fixtures/photo.jpg', import.meta.url));

// A piece filed from a photo the quick way (the home's file-photo door uses the batch): Add
// pieces' Review is walked in photo-pieces.spec.
async function filePhoto(api: APIRequestContext): Promise<void> {
  const bytes = readFileSync(PHOTO);
  await agreeToAi(api);
  const upload = await api.post('/api/v1/uploads', {
    data: { kind: 'wardrobe', contentType: 'image/jpeg', bytes: bytes.length },
  });
  const { assetId, upload: put } = await upload.json();
  expect((await fetch(put.url, { method: 'PUT', headers: put.headers, body: bytes })).ok).toBe(
    true,
  );
  expect((await api.post(`/api/v1/uploads/${assetId}/complete`)).ok()).toBe(true);
  const batch = await api.post('/api/v1/wardrobe/items/batch', { data: { assetIds: [assetId] } });
  expect(batch.status()).toBe(202);
}

test.beforeEach(({ context }) => isolateClientIp(context));

test('photos become pieces she can edit, remove and undo', async ({ page }) => {
  await signIn(page);
  await declineConsent(page);
  await page.goto('/wardrobe');
  await expect(
    page.getByRole('heading', { name: 'Start with the basics', exact: true }),
  ).toBeVisible();

  await filePhoto(page.request);
  await page.reload();
  const pieces = page.getByRole('list', { name: 'Pieces' });
  // Read by the offline fake: the piece fills in without a reload.
  await expect(pieces.getByRole('heading', { name: 'Camel wool coat' })).toBeVisible({
    timeout: 30_000,
  });

  await pieces.getByRole('link', { name: /Camel wool coat/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Camel wool coat' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Photo of Camel wool coat' })).toBeVisible();
  // Change photo sits on the photograph (legacy rb-pc-rephoto): a pick uploads and replaces it.
  await expect(page.getByRole('button', { name: 'Replace photo' })).toBeVisible();
  const changed = page.waitForResponse(
    (r) => /\/wardrobe\/items\/[^/]+\/photo$/.test(r.url()) && r.request().method() === 'POST',
  );
  // Her yes to Gemini is on her account (filePhoto), so the disc opens her photos at once.
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Replace photo' }).click();
  await (await chooser).setFiles(PHOTO);
  expect((await changed).status()).toBe(200);
  await expect(page.getByRole('img', { name: 'Photo of Camel wool coat' })).toBeVisible();
  // Rotate sits beside it: a tap turns her photograph a quarter clockwise, read by nothing.
  const rotated = page.waitForResponse(
    (r) => /\/wardrobe\/items\/[^/]+\/rotate$/.test(r.url()) && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Rotate photo' }).click();
  expect((await rotated).status()).toBe(200);
  await expect(page.getByRole('img', { name: 'Photo of Camel wool coat' })).toBeVisible();
  // Every fact is a row that opens its own drawer, and the line under the name is the truth:
  // a brand she adds shows there at once, with no form to save.
  // The PIECE tab leads (PRD rev 3 §7.3): the Brand row opens its drawer.
  await page.getByRole('button', { name: /^Brand/ }).click();
  const brand = page.getByRole('dialog', { name: 'Brand' });
  await brand.getByLabel('Brand').fill('Harbour');
  await brand.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: /^Brand.*Harbour/ })).toBeVisible();

  // Category drills Category › Subcategory › Item type, from wardrobe_taxonomy.
  await page.getByRole('button', { name: /^Category/ }).click();
  // The sheet opens where the piece already sits (Outerwear › Coats): the level is the title, the
  // family its eyebrow, and the back chevron steps out a level at a time.
  const cat = page.getByRole('dialog', { name: 'Coats' });
  await cat.getByRole('button', { name: 'Back to Outerwear' }).click();
  await page
    .getByRole('dialog', { name: 'Outerwear' })
    .getByRole('button', { name: 'Back to Category' })
    .click();
  const top = page.getByRole('dialog', { name: 'Category' });
  await top.getByRole('button', { name: 'Tops', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Tops' })
    .getByRole('button', { name: 'T-shirts & tees' })
    .click();
  // A pick saves and closes the sheet (the record's rows, no form to save); the row reads the leaf.
  await page
    .getByRole('dialog', { name: 'T-shirts & tees' })
    .getByRole('button', { name: 'Crew neck t-shirt' })
    .click();
  await expect(page.getByRole('button', { name: /^Category.*Crew neck t-shirt/ })).toBeVisible();

  // What she wears it for is a styling signal, so it is hers to set and reads back on the row.
  // Her tags live on the WEARING tab, in the one Tags drawer a look shares.
  await page.getByRole('tab', { name: 'Wearing' }).click();
  await page.getByRole('button', { name: /^Tags/ }).click();
  const wear = page.getByRole('dialog', { name: 'Tags' });
  await wear.getByRole('button', { name: 'Tag it Work', exact: true }).click();
  await wear.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: /Tags.*Work/ })).toBeVisible();

  // Material is the fourth row of Colour & material: the read files Wool, a pick from another
  // family answers it, and "Not sure" files nothing.
  // Material lives on the COLOUR tab.
  await page.getByRole('tab', { name: 'Colour' }).click();
  await expect(page.getByRole('button', { name: /^Material.*Wool/ })).toBeVisible();
  await page.getByRole('button', { name: /^Material/ }).click();
  // The families fold (canvas 3b): the list opens on hers, one family open at a time, and a
  // closed family names what is picked inside it.
  const fabric = page.getByRole('dialog', { name: 'Material' });
  await expect(fabric.getByRole('button', { name: 'Natural', exact: true })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(fabric.getByRole('radio', { name: /Wool/ })).toHaveAttribute('aria-checked', 'true');
  await fabric.getByRole('button', { name: 'Cloths', exact: true }).click();
  await expect(fabric.getByRole('button', { name: 'Natural, Wool' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await fabric.getByRole('radio', { name: /Denim/ }).click();
  await expect(page.getByRole('button', { name: /^Material.*Denim/ })).toBeVisible();
  await page.getByRole('button', { name: /^Material/ }).click();
  await page
    .getByRole('dialog', { name: 'Material' })
    .getByRole('button', { name: 'Not sure' })
    .click();
  // An empty row reads Add (canvas 3b).
  await expect(page.getByRole('button', { name: /^Material.*Add/ })).toBeVisible();

  // A colour is a family list too: open a family, pick a shade, the row names it.
  await page.getByRole('button', { name: /^Colour/ }).click();
  const colour = page.getByRole('dialog', { name: 'Colour' });
  await colour.getByRole('button', { name: 'Greens', exact: true }).click();
  await colour.getByRole('button', { name: 'Sage', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Colour.*Sage/ })).toBeVisible();

  // The Name row (✎) edits her name for it; Save waits until the name has changed. The bar's
  // title is the page's h1.
  await page.getByRole('tab', { name: 'Piece' }).click();
  await page.getByRole('button', { name: /^Name/ }).click();
  const name = page.getByRole('dialog', { name: 'Name' });
  await name.getByLabel('Name').fill('Camel wool coat');
  await expect(name.getByRole('button', { name: 'Save' })).toBeDisabled();
  await name.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Camel wool coat' })).toBeVisible();
  // The favourite star sits in the page's bar, opposite ‹ (Annie, 9 Nov; "favourite", 2 Dec), and
  // says what it did.
  await page.getByRole('button', { name: 'Add Camel wool coat to favourites' }).click();
  await expect(page.getByText('Added to favourites').first()).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Remove Camel wool coat from favourites' }),
  ).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/wardrobe');
  // The web opens on the grid; the count row counts.
  await expect(page.getByText('1 piece', { exact: true })).toBeVisible();
  // The tile (Shop tab design, 2 Dec): "New" before the first wear, and the star beside the text.
  await expect(pieces.getByText('New', { exact: true })).toBeVisible();
  await expect(
    pieces.getByRole('button', { name: 'Remove Camel wool coat from favourites' }),
  ).toHaveAttribute('aria-pressed', 'true');
  // The list is the shared piece row (canvas 3b): the category in small caps, the brand beneath,
  // "New" at the right; it swipes (or tabs) to Delete, which asks first (R14).
  await page.getByRole('radio', { name: 'List', exact: true }).click();
  await expect(pieces.getByRole('button', { name: /favourites/ })).toHaveCount(0);
  // Re-filed above as a crew neck tee, so the row's category reads Tops now.
  await expect(pieces.getByText('Tops', { exact: true })).toBeVisible();
  await expect(pieces.getByText('Harbour', { exact: true })).toBeVisible();
  await expect(pieces.getByText('New', { exact: true })).toBeVisible();
  // A drag to the left past the threshold asks, and Delete lets it go (legacy swipe, with a mouse
  // here).
  const row = pieces.getByRole('heading', { name: 'Camel wool coat' });
  const box = await row.boundingBox();
  if (!box) throw new Error('no row');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (const dx of [20, 60, 120, 200]) {
    await page.mouse.move(box.x + box.width / 2 - dx, box.y + box.height / 2);
  }
  await page.mouse.up();
  const ask = page.getByRole('alertdialog', { name: 'Delete this piece?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(pieces).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(
    page.getByRole('list', { name: 'Pieces' }).getByRole('heading', { name: 'Camel wool coat' }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText('Harbour')).toBeVisible();
});

test('a wish becomes a piece from Save to wardrobe on its page, and removal can be undone', async ({
  page,
}) => {
  await signIn(page);
  await declineConsent(page);
  await page.goto('/wardrobe/wishlist');
  await expect(page.getByRole('heading', { name: 'Nothing on your wishlist' })).toBeVisible();
  // Wishes arrive through Add pieces now (walked in inbox-ui / photo-pieces); seed them directly.
  for (const label of ['Black leather loafers', 'Silk scarf']) {
    const created = await page.request.post('/api/v1/wishlist/items', { data: { label } });
    expect(created.status()).toBe(201);
  }
  await page.reload();
  const wishes = page.getByRole('list', { name: 'Wishlist' });
  for (const label of ['Black leather loafers', 'Silk scarf']) {
    await expect(wishes.getByText(label)).toBeVisible();
  }
  await expect(page.getByText('2 wishlisted')).toBeVisible();
  await expect(wishes.getByText('Not yours yet').first()).toBeVisible();
  await page.getByRole('radio', { name: 'List', exact: true }).click();

  // Keyboard: tabbing to Remove slides the row open; Enter lets it go. (The rose heart beside the
  // price is the other way: "Remove Silk scarf from your wishlist".)
  await expect(
    wishes.getByRole('button', { name: 'Remove Silk scarf from your wishlist' }),
  ).toBeVisible();
  await wishes.getByRole('button', { name: 'Remove Silk scarf', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(wishes.getByText('Silk scarf')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(wishes.getByText('Silk scarf')).toBeVisible();

  // The wish's page (WishlistPiece, 2 Dec): its heart lets the wish go and goes back, behind Undo;
  // there is no Delete piece on a wish.
  await wishes.getByRole('link', { name: 'Silk scarf' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Silk scarf' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete piece' })).toHaveCount(0);
  await page.getByTestId('wish-heart').click();
  await expect(page).toHaveURL(/\/wardrobe\/wishlist$/);
  await expect(wishes.getByText('Silk scarf')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(wishes.getByText('Silk scarf')).toBeVisible();

  // Save to wardrobe asks nothing: the wish becomes a piece, and the page the piece's. It is the
  // outline at the end of the page, or the footer's one button while the Shop is shut and the wish
  // has no link (PRD amendment, 2 Dec).
  await wishes.getByRole('link', { name: 'Black leather loafers' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Black leather loafers' }),
  ).toBeVisible();
  await page.getByTestId('wish-to-wardrobe').click();
  await expect(page.getByText('Saved to your wardrobe', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/piece\/[0-9a-f-]{36}$/);
  await page.goto('/wardrobe/wishlist');
  await expect(page.getByText('Black leather loafers')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Owned' }).click();
  await expect(
    page
      .getByRole('list', { name: 'Pieces' })
      .getByRole('heading', { name: 'Black leather loafers' }),
  ).toBeVisible();
});
