import { queryKeys } from '@robes/api-client/react';
import { consent, filters, lookbook, tags as tagsCopy, ui, wardrobe, you } from '@robes/copy';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Image as ExpoImage } from 'expo-image';
import { useState } from 'react';
import { AddPiecesSheet } from '../src/features/wardrobe/add/AddPiecesSheet';
import { PieceDetail } from '../src/features/wardrobe/PieceDetail';
import { WardrobeView } from '../src/features/wardrobe/WardrobeView';
import { rememberPreview } from '../src/lib/local-previews';
import { errorReply, ME, mockFetch, renderWithApi } from './support/api';
import { AGREED, PIECE_ID, piece } from './support/fixtures';
import { mockParams, mockRouter } from './support/router';

jest.mock('expo-router', () => jest.requireActual('./support/router').mockRouterModule);
jest.mock('../src/lib/auth-client', () => ({ authClient: { getCookie: () => null } }));

beforeEach(() => jest.clearAllMocks());

test('the grid lists pieces, pages with the cursor and opens a piece', async () => {
  const second = piece({ id: '77777777-7777-4777-8777-777777777777', label: 'Silk scarf' });
  const calls = mockFetch({
    'GET /me': ME,
    'GET /wardrobe/items': (_: RequestInit, url: string) =>
      url.includes('cursor=next')
        ? { items: [second], nextCursor: null }
        : { items: [piece()], nextCursor: 'next' },
  });
  await renderWithApi(<WardrobeView />);
  expect(await screen.findByText('Camel wool coat')).toBeTruthy();
  await fireEvent(screen.getByTestId('pieces-list'), 'onEndReached');
  expect(await screen.findByText('Silk scarf')).toBeTruthy();
  expect(calls.filter((c) => c.path.endsWith('/wardrobe/items'))).toHaveLength(2);
  await fireEvent.press(screen.getByRole('button', { name: 'Camel wool coat' }));
  expect(mockRouter.push).toHaveBeenCalledWith(`/piece/${PIECE_ID}`);
});

// "Add another" and the old /wardrobe/add address land on the one Add pieces sheet (addPiecesHref),
// over the segment the pieces go to.
test('?add=wishlist opens the Add pieces sheet over the Wishlist', async () => {
  mockFetch({
    'GET /me': ME,
    'GET /wardrobe/items': { items: [], nextCursor: null },
    'GET /wishlist/items': { items: [], nextCursor: null },
    'GET /inbox': { items: [], count: 0, counts: { inbox: 0, added: 0, discarded: 0 } },
  });
  mockParams.add = 'wishlist';
  try {
    await renderWithApi(<WardrobeView />);
    expect(await screen.findByTestId('add-pieces-sheet')).toBeTruthy();
    expect(await screen.findByText(wardrobe.wishlistEmpty.title)).toBeTruthy();
    expect(mockRouter.setParams).toHaveBeenCalledWith({ add: undefined });
  } finally {
    delete mockParams.add;
  }
});

test('an empty wardrobe invites her to add pieces: the Add pieces sheet, its three tiles', async () => {
  mockFetch({
    'GET /me': ME,
    'GET /wardrobe/items': { items: [], nextCursor: null },
    'GET /inbox': { items: [], count: 2, counts: { inbox: 2, added: 0, discarded: 0 } },
  });
  await renderWithApi(<WardrobeView />);
  expect(await screen.findByText(wardrobe.empty.title)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: `+ ${wardrobe.empty.action}` }));
  expect(await screen.findByTestId('add-pieces-sheet')).toBeTruthy();
  expect(screen.getByRole('header', { name: wardrobe.addSheet.titleTo.wardrobe })).toBeTruthy();
  // From receipt carries the count waiting; Paste URL turns the sheet into Add from Link.
  expect(
    await screen.findByRole('button', { name: `${wardrobe.addSheet.fromReceipt}, 2` }),
  ).toBeTruthy();
  await fireEvent.press(screen.getByTestId('add-sheet-link'));
  expect(await screen.findByText(wardrobe.addSheet.linkTitle)).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('add-sheet-url'), 'https://shop.test/coat');
  await fireEvent.press(screen.getByTestId('add-sheet-read'));
  await waitFor(() =>
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/wardrobe/link',
      params: { to: 'wardrobe', url: 'https://shop.test/coat' },
    }),
  );
});

// The wardrobe box moved off Home (Annie, 16 Dec 2026): under the filters on her whole wardrobe,
// put away while she searches; above the empty state at none, where the header's ink + steps aside.
test('the box sits on unfiltered Owned and goes while she searches', async () => {
  mockFetch({
    'GET /me': ME,
    'GET /wardrobe/items': { items: [piece()], nextCursor: null },
    'GET /wardrobe/summary': { total: 6, categories: [{ category: 'Outerwear', count: 6 }] },
  });
  await renderWithApi(<WardrobeView />);
  expect(await screen.findByTestId('wardrobe-box')).toBeTruthy();
  expect(screen.getByTestId('wardrobe-add').props.className).toContain('bg-ink');
  await fireEvent.changeText(screen.getByTestId('wardrobe-search'), 'coat');
  await waitFor(() => expect(screen.queryByTestId('wardrobe-box')).toBeNull());
  await fireEvent.changeText(screen.getByTestId('wardrobe-search'), '');
  expect(await screen.findByTestId('wardrobe-box')).toBeTruthy();
});

test('at none the box leads the empty state, whose button is the only add', async () => {
  mockFetch({
    'GET /me': ME,
    'GET /wardrobe/items': { items: [], nextCursor: null },
    'GET /wardrobe/summary': { total: 0, categories: [] },
  });
  await renderWithApi(<WardrobeView />);
  expect(await screen.findByText(wardrobe.empty.title)).toBeTruthy();
  expect(await screen.findByTestId('wardrobe-box')).toBeTruthy();
  expect(screen.getByRole('button', { name: `+ ${wardrobe.empty.action}` })).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId('wardrobe-add')).toBeNull());
});

// Tested in Expo Go (Annie, 18 Dec 2026): the pieces wrapped two across, and the button sat below the
// fold of a page that wouldn't scroll.
test('the empty wardrobe scrolls to its button, its pieces three across', async () => {
  mockFetch({
    'GET /me': ME,
    'GET /wardrobe/items': { items: [], nextCursor: null },
    'GET /wardrobe/summary': { total: 0, categories: [] },
  });
  await renderWithApi(<WardrobeView />);
  const button = await screen.findByRole('button', { name: `+ ${wardrobe.empty.action}` });
  const scroll = screen.getByTestId('wardrobe-empty-scroll');
  expect(within(scroll).getByRole('button', { name: `+ ${wardrobe.empty.action}` })).toBe(button);
  const jacket = screen.getByText('Jacket').parent;
  const grid = jacket?.parent;
  if (!jacket || !grid) throw new Error('the pieces grid is missing');
  const cell = jacket.props.style.width as number;
  const { width, columnGap } = grid.props.style as { width: number; columnGap: number };
  expect(3 * cell + 2 * columnGap).toBeLessThanOrEqual(width);
});

// The canvas's piece page (3b): the bar names it ("New piece" while Robes reads), ‹ at the left, the
// Hero Rack star at the right; no styling buttons above the tabs (Annie, 9 Nov).
test('a reading piece says so in its bar, under ‹ and beside the star', async () => {
  mockFetch({ [`GET /wardrobe/items/${PIECE_ID}`]: piece({ status: 'reading', image: null }) });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  expect(await screen.findByText(wardrobe.reading)).toBeTruthy();
  expect(screen.getByRole('header', { name: wardrobe.newPiece })).toBeTruthy();
  expect(screen.getByTestId('piece-back')).toBeTruthy();
  expect(screen.getByRole('button', { name: wardrobe.card.star('Camel wool coat') })).toBeTruthy();
  expect(screen.queryByRole('button', { name: wardrobe.piece.stylePiece })).toBeNull();
});

// Audit F5: a piece that won't load says why and offers Try again.
test('a piece that won’t load offers Try again', async () => {
  let fail = true;
  mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: () =>
      fail ? errorReply(500, 'internal') : piece({ status: 'ready' }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  const retry = await screen.findByRole('button', { name: ui.retry }, { timeout: 4000 });
  fail = false;
  await fireEvent.press(retry);
  expect(await screen.findByRole('tab', { name: wardrobe.piece.tabs.piece })).toBeTruthy();
});

// Audit F3: a piece Robes couldn't read is never a dead end: Try again reads its photo anew.
test('a piece Robes couldn’t read offers Try again, which reads it anew', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({ status: 'failed' }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`POST /wardrobe/items/${PIECE_ID}/read`]: piece({ status: 'reading' }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  expect(await screen.findByText(wardrobe.noPieceFound)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('piece-read-again'));
  await waitFor(() =>
    expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/read'))).toBe(true),
  );
  expect(await screen.findByText(wardrobe.reading)).toBeTruthy();
});

test('Rotate spins her photograph at the tap; taps made meanwhile go together once it lands', async () => {
  const prefetch = jest.spyOn(ExpoImage, 'prefetch').mockResolvedValue(true);
  const TURNED = ['5b0a3c2e-1d4f-4a6b-9c8d-7e6f5a4b3c21', '6c1b4d3f-2e5a-4b7c-8d9e-8f7a6b5c4d32'];
  // The photograph the piece shows: RenditionFn hands it the turned one once it has rendered.
  let shown: string | null = null;
  let land: () => void = () => {};
  const image = (assetId: string) => {
    const base = piece().image;
    if (!base) throw new Error('the fixture has a photo');
    return { ...base, assetId };
  };
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: () => (shown ? piece({ image: image(shown) }) : piece()),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    // The first turn renders when the test says; the next at once.
    [`POST /wardrobe/items/${PIECE_ID}/rotate`]: () => {
      const n = calls.filter((c) => c.path.endsWith('/rotate')).length - 1;
      const assetId = TURNED[n] as string;
      if (n === 0) {
        land = () => {
          shown = assetId;
        };
      } else shown = assetId;
      return { assetId };
    },
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  const rotate = await screen.findByRole('button', { name: wardrobe.piece.rotatePhoto });
  await fireEvent.press(rotate);
  await fireEvent.press(rotate);
  await fireEvent.press(rotate);
  // Replace stays to hand while a turn is on its way (a tester, 14 Dec), and Rotate keeps
  // answering.
  expect(
    screen.getByRole('button', { name: wardrobe.piece.changePhoto }).props.accessibilityState,
  ).toMatchObject({ disabled: false });
  const rotations = () => calls.filter((c) => c.path.endsWith('/rotate')).map((c) => c.body);
  await waitFor(() => expect(rotations()).toEqual([{ degrees: 90 }]));
  await act(async () => land());
  // Once the first quarter lands, the two taps made meanwhile go as one half turn.
  await waitFor(() => expect(rotations()).toEqual([{ degrees: 90 }, { degrees: 180 }]), {
    timeout: 5000,
  });
  // Both turns land: each turned photograph is loaded before it stands in.
  await waitFor(() => expect(prefetch).toHaveBeenCalledTimes(2), { timeout: 5000 });
  prefetch.mockRestore();
}, 15_000);

test('a piece with only a Shop picture has nothing of hers to rotate', async () => {
  mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({
      image: {
        assetId: '00000000-0000-0000-0000-000000000000',
        status: 'ready',
        width: null,
        height: null,
        blurhash: null,
        renditions: [],
        cutout: 'https://cdn.test/coat.png',
      },
    }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  expect(await screen.findByRole('button', { name: wardrobe.piece.changePhoto })).toBeTruthy();
  expect(screen.queryByRole('button', { name: wardrobe.piece.rotatePhoto })).toBeNull();
});

test('each fact is its own drawer: a brand saves and the PIECE row shows it at once', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({ brand: null }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ brand: 'Toteme' }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  // The PIECE tab leads (PRD rev 3 §7.3): Name, Category, Brand, Size, Price, Notes.
  expect(await screen.findByRole('tab', { name: wardrobe.piece.tabs.piece })).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: `${wardrobe.piece.brand}: ${wardrobe.piece.add}` }),
  );
  await fireEvent.changeText(screen.getByLabelText(wardrobe.piece.brand), 'Toteme');
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.piece.saveField }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ brand: 'Toteme' });
  expect(await screen.findByText('Toteme')).toBeTruthy();
});

test('COLOUR and WEARING hold their rows; Worn opens the record; Delete piece asks first', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({ wearCount: 2 }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: {
      items: [
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
          wornOn: '2026-10-27',
          lookId: null,
          lookName: 'Office',
        },
      ],
      undated: 0,
    },
    [`DELETE /wardrobe/items/${PIECE_ID}`]: { ok: true },
    'GET /looks': { items: [], nextCursor: null },
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  // The colour rows wait on their tab.
  expect(await screen.findByRole('tab', { name: wardrobe.piece.tabs.colour })).toBeTruthy();
  expect(screen.queryByText(wardrobe.piece.rows.material)).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: wardrobe.piece.tabs.colour }));
  expect(screen.getByText(wardrobe.piece.rows.material)).toBeTruthy();
  // WEARING: Worn reads the count and the last day, Seasons the four seasons filed.
  await fireEvent.press(screen.getByRole('tab', { name: wardrobe.piece.tabs.wearing }));
  expect(await screen.findByText('2 times · last 27 Oct')).toBeTruthy();
  expect(screen.getByText('Autumn · Winter')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.worn}: 2 times · last 27 Oct` }),
  );
  expect(await screen.findByText('Office')).toBeTruthy();
  // The footer holds Style this piece alone (piece pages design, 2 Dec); Delete piece ends the
  // page's content, outside it.
  const foot = within(screen.getByTestId('piece-footer'));
  expect(foot.getByRole('button', { name: wardrobe.piece.stylePiece })).toBeTruthy();
  expect(foot.queryByTestId('delete-piece')).toBeNull();
  // Delete piece (R14): the dialog asks; Cancel keeps it, Delete lets it go and leaves.
  await fireEvent.press(screen.getByTestId('delete-piece'));
  expect(await screen.findByText(wardrobe.piece.deleteTitle)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.piece.cancel }));
  expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  await fireEvent.press(screen.getByTestId('delete-piece'));
  await fireEvent.press(await screen.findByRole('button', { name: wardrobe.piece.deleteConfirm }));
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
});

test('Seasons are the four seasons, each tap the answer; none filed reads Year round', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({ seasons: [], seasonBand: 'year_round' }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ seasons: ['spring'] }),
    'GET /looks': { items: [], nextCursor: null },
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(await screen.findByRole('tab', { name: wardrobe.piece.tabs.wearing }));
  await fireEvent.press(
    screen.getByRole('button', {
      name: `${wardrobe.piece.rows.season}: ${wardrobe.filter.seasons.year_round}`,
    }),
  );
  // The Lookbook's own list: Year round first (on, as nothing is filed), then the seasons.
  const seasons = lookbook.savedLook.seasonsView;
  expect(
    (await screen.findByRole('button', { name: seasons.yearRound })).props.accessibilityState,
  ).toMatchObject({ selected: true });
  await fireEvent.press(screen.getByRole('button', { name: seasons.names.spring }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ seasons: ['spring'] });
});

test('the category drills Category › Subcategory › Item type and files the legacy column', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece(),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(
    await screen.findByRole('button', {
      name: `${wardrobe.piece.rows.category}: ${piece().categoryL2}`,
    }),
  );
  // It opens where the piece already sits (Outerwear › Coats): the family is the eyebrow over
  // the level, "Just coats" leads in the serif and carries the check; back walks out a level.
  expect(screen.getByRole('header', { name: 'Coats' })).toBeTruthy();
  expect(screen.getByText('Outerwear')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: wardrobe.piece.taxonomy.justThis('Coats') }).props
      .accessibilityState,
  ).toMatchObject({ selected: true });
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.fields.back('Outerwear') }));
  await fireEvent.press(
    screen.getByRole('button', { name: wardrobe.fields.back(wardrobe.piece.rows.category) }),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Tops' }));
  await fireEvent.press(screen.getByRole('button', { name: 'T-shirts & tees' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Crew neck t-shirt' }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
    categoryL2: 'T-shirts & tees',
    categoryL3: 'Crew neck t-shirt',
  });
});

test('wear it for is hers to set, and each tap is the answer', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ wearFor: ['Everyday', 'Work'] }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
    'GET /tags': {
      items: ['Everyday', 'Work'].map((label, i) => ({
        id: `00000000-0000-4000-8000-00000000000${i}`,
        label,
        isSeed: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        looks: 0,
        pieces: 0,
      })),
    },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(await screen.findByRole('tab', { name: wardrobe.piece.tabs.wearing }));
  await fireEvent.press(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.wearFor}: Everyday` }),
  );
  await fireEvent.press(await screen.findByRole('button', { name: tagsCopy.toggle('Work') }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  // The tags ride into the prompt when a look is built around the piece, so they are the write.
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
    wearFor: ['Everyday', 'Work'],
  });
});

test('a colour answers on the tap, from the family list and its shades', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ colourShade: 'navy' }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(await screen.findByRole('tab', { name: wardrobe.piece.tabs.colour }));
  // The fixture is filed as Camel, so the row says so.
  await fireEvent.press(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.colour}: Camel` }),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Blues' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Navy' }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  // Picking IS the answer: no second step, and the print is a separate row.
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
    colourShade: 'navy',
    colourExtra: [],
  });
});

test('additional colours: the main colour sits dimmed, a pick saves and the list stays', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ colourExtra: ['sand'] }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(await screen.findByRole('tab', { name: wardrobe.piece.tabs.colour }));
  await fireEvent.press(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.extra}: ${wardrobe.piece.add}` }),
  );
  // Nothing extra yet, so the list opens on the first family.
  expect(screen.getByRole('button', { name: 'Blacks' }).props.accessibilityState).toMatchObject({
    expanded: true,
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Neutrals' }));
  // Camel is the main colour: dimmed and not offered again.
  expect(screen.getByRole('button', { name: 'Camel' }).props.accessibilityState).toMatchObject({
    disabled: true,
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Sand' }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
    colourShade: 'camel',
    colourExtra: ['sand'],
  });
  expect(screen.getByRole('button', { name: 'Sand' }).props.accessibilityState).toMatchObject({
    selected: true,
  });
});

test('a brand Robes named from the design marks Check on the Brand row', async () => {
  mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({ brand: 'Sézane', brandCheck: true }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  expect(
    await screen.findByRole('button', {
      name: `${wardrobe.piece.brand}: Sézane. ${wardrobe.piece.brandCheck}`,
    }),
  ).toBeTruthy();
});

test('material is a row of Colour & material: the read marks Check, a pick answers it', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({ material: 'wool', materialCheck: true }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ material: 'denim' }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(await screen.findByRole('tab', { name: wardrobe.piece.tabs.colour }));
  // Robes was unsure, so the row says so until she answers it.
  const row = await screen.findByRole('button', {
    name: `${wardrobe.piece.rows.material}: Wool. ${wardrobe.material.check}`,
  });
  expect(screen.getByText(wardrobe.piece.check)).toBeTruthy();
  await fireEvent.press(row);
  // The list opens on the family of what is filed, with that material checked (canvas 3b).
  expect(screen.getByRole('radio', { name: 'Wool' }).props.accessibilityState).toMatchObject({
    checked: true,
  });
  expect(
    screen.getByRole('button', { name: wardrobe.material.notSure }).props.accessibilityState,
  ).toMatchObject({ selected: false });
  // One family is open at a time: Cloths opens, Natural folds and names what is picked in it.
  await fireEvent.press(screen.getByRole('button', { name: 'Cloths' }));
  expect(
    screen.getByRole('button', { name: 'Natural, Wool' }).props.accessibilityState,
  ).toMatchObject({ expanded: false });
  expect(screen.queryByRole('radio', { name: 'Wool' })).toBeNull();
  expect(screen.getByText('Sequins & glitter')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Denim' }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ material: 'denim' });
});

test('"Not sure" files no material', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({ material: 'silk' }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ material: null }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(await screen.findByRole('tab', { name: wardrobe.piece.tabs.colour }));
  await fireEvent.press(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.material}: Silk` }),
  );
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.material.notSure }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ material: null });
});

test('an unfiled material reads as the door, and its sheet opens on Natural', async () => {
  mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(await screen.findByRole('tab', { name: wardrobe.piece.tabs.colour }));
  await fireEvent.press(
    screen.getByRole('button', {
      name: `${wardrobe.piece.rows.material}: ${wardrobe.piece.add}`,
    }),
  );
  expect(screen.getByRole('radio', { name: 'Cotton' })).toBeTruthy();
  // Nothing filed: "Not sure" is the warm one.
  expect(
    screen.getByRole('button', { name: wardrobe.material.notSure }).props.accessibilityState,
  ).toMatchObject({ selected: true });
});

test('an empty row reads Add (canvas 3b); a long category keeps its label whole', async () => {
  mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({
      brand: null,
      categoryL2: 'Jumpers & sweaters',
      categoryL3: 'Crew neck jumper',
      notes: 'Runs small.',
    }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  // The leaf of the category, not its path.
  expect(
    await screen.findByRole('button', {
      name: `${wardrobe.piece.rows.category}: Crew neck jumper`,
    }),
  ).toBeTruthy();
  expect(
    screen.getByRole('button', { name: `${wardrobe.piece.brand}: ${wardrobe.piece.add}` }),
  ).toBeTruthy();
  // A filled note prints beneath; the row says Edit, and a reader hears the note.
  expect(screen.getByText(wardrobe.fields.edit)).toBeTruthy();
  expect(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.notes}: Runs small.` }),
  ).toBeTruthy();
  const label = screen.getByText(wardrobe.piece.rows.category);
  expect(label.props.numberOfLines).toBe(1);
  expect(label.props.style).toEqual(
    expect.arrayContaining([expect.objectContaining({ flexShrink: 0 })]),
  );
});

test('a typed field waits for a change: Save is off until the brand has words', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({ brand: null }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ brand: 'Toteme' }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(
    await screen.findByRole('button', {
      name: `${wardrobe.piece.brand}: ${wardrobe.piece.add}`,
    }),
  );
  const save = () => screen.getByRole('button', { name: wardrobe.piece.saveField });
  expect(save().props.accessibilityState.disabled).toBe(true);
  // No eyebrow repeats the title, and the sheet closes from its own ×.
  expect(screen.getAllByText(wardrobe.piece.brand)).toHaveLength(2);
  expect(screen.getByPlaceholderText(wardrobe.fields.brand.placeholder)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText(wardrobe.piece.brand), 'Toteme');
  expect(save().props.accessibilityState.disabled).toBe(false);
  await fireEvent.press(save());
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ brand: 'Toteme' });
});

test('a price is filed with its currency, read from the chips', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({ price: null, currency: null }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ price: 89.99, currency: 'GBP' }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(
    await screen.findByRole('button', {
      name: `${wardrobe.piece.rows.price}: ${wardrobe.piece.add}`,
    }),
  );
  expect(screen.getByText(wardrobe.fields.price.helper)).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: wardrobe.fields.price.chip('£', 'GBP') }),
  );
  await fireEvent.changeText(screen.getByLabelText(wardrobe.piece.rows.price), '89,99');
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.piece.saveField }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ price: 89.99, currency: 'GBP' });
});

test('a size steps along the category’s scale, with the conversion beside it', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece({ size: 'UK 12' }),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ size: 'UK 14' }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(
    await screen.findByRole('button', { name: `${wardrobe.piece.rows.size}: UK 12` }),
  );
  expect(screen.getByText(wardrobe.fields.size.conversion(40, 8))).toBeTruthy();
  expect(
    screen.getByRole('button', { name: wardrobe.piece.saveField }).props.accessibilityState
      .disabled,
  ).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.fields.size.up }));
  expect(screen.getByText('UK 14')).toBeTruthy();
  expect(screen.getByText(wardrobe.fields.size.conversion(42, 10))).toBeTruthy();
  expect(screen.getByRole('button', { name: wardrobe.fields.size.notSure })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.piece.saveField }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ size: 'UK 14' });
});

test('a print is a list with its own drawn square; a pick saves', async () => {
  // The row reads Add until a print is filed (canvas 3b); the list still names Plain.
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ print: 'stripes' }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(await screen.findByRole('tab', { name: wardrobe.piece.tabs.colour }));
  await fireEvent.press(
    screen.getByRole('button', {
      name: `${wardrobe.piece.rows.print}: ${wardrobe.piece.add}`,
    }),
  );
  expect(
    screen.getByRole('radio', { name: wardrobe.colour.plain }).props.accessibilityState,
  ).toMatchObject({ checked: true });
  expect(screen.getByTestId('print-swatch-stripes')).toBeTruthy();
  expect(screen.queryByRole('button', { name: wardrobe.piece.done })).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Stripes' }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ print: 'stripes' });
});

test('a piece’s tags are the one Tags drawer: a tag typed is made and ticked at once', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ wearFor: ['Everyday', 'Weekend casual'] }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
    'GET /tags': {
      items: [
        {
          id: '00000000-0000-4000-8000-000000000001',
          label: 'Everyday',
          isSeed: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          looks: 0,
          pieces: 1,
        },
      ],
    },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(await screen.findByRole('tab', { name: wardrobe.piece.tabs.wearing }));
  await fireEvent.press(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.wearFor}: Everyday` }),
  );
  const sheet = within(await screen.findByTestId('tags-sheet'));
  // Done sits in the header; there is no ×.
  expect(sheet.getByRole('button', { name: tagsCopy.done })).toBeTruthy();
  expect(sheet.queryByRole('button', { name: 'Close' })).toBeNull();
  expect(await sheet.findByRole('button', { name: tagsCopy.toggle('Everyday') })).toBeTruthy();
  await fireEvent.changeText(sheet.getByLabelText(tagsCopy.add), 'Weekend casual');
  await fireEvent(sheet.getByLabelText(tagsCopy.add), 'submitEditing');
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
    wearFor: ['Everyday', 'Weekend casual'],
  });
});

test('removing a piece goes back and offers Undo, which restores it', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`DELETE /wardrobe/items/${PIECE_ID}`]: { ok: true },
    [`POST /wardrobe/items/${PIECE_ID}/restore`]: piece(),
    'GET /wardrobe/items': { items: [piece()], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  // Delete piece asks first (R14); Delete lets it go, and Undo still follows in the toast.
  await fireEvent.press(await screen.findByTestId('delete-piece'));
  await fireEvent.press(await screen.findByRole('button', { name: wardrobe.piece.deleteConfirm }));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(await screen.findByText(wardrobe.deleted)).toBeTruthy();
  await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: wardrobe.undo }));
  });
  await waitFor(() => expect(calls.some((c) => c.path.endsWith('/restore'))).toBe(true));
});

// Plan 2026-12-08-piece-length: the Length drawer is her skirt's lengths, a tap the answer; a name
// that says another length is offered renamed, and only Rename renames it. Web twin:
// app/src/components/wardrobe/length-rename.test.ts.
const skirt = (overrides: Parameters<typeof piece>[0] = {}) =>
  piece({
    label: 'Navy satin midi skirt',
    category: 'Bottoms',
    categoryL2: 'Skirts',
    ...overrides,
  });

test('a length saves on the tap, and Rename offers the name it now reads', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: skirt(),
    [`PATCH /wardrobe/items/${PIECE_ID}`]: (init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      return body.label
        ? skirt({ label: body.label, length: 'ankle' })
        : skirt({ length: 'ankle' });
    },
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  // An older piece named "midi": its Length row asks about the name's guess (Annie, 10 Dec 2026).
  await fireEvent.press(
    await screen.findByRole('button', {
      name: `${wardrobe.piece.rows.length}: ${wardrobe.length.ask('midi')}. ${wardrobe.length.check}`,
    }),
  );
  // Not set, then the skirt's five lengths.
  expect(await screen.findByRole('button', { name: wardrobe.length.clear })).toBeTruthy();
  expect(screen.getByRole('button', { name: wardrobe.length.choices.floor })).toBeTruthy();
  expect(screen.queryByRole('button', { name: wardrobe.length.choices.longline })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.length.choices.ankle }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.body)).toEqual([
    { length: 'ankle' },
  ]);
  expect(
    await screen.findByText(wardrobe.length.renameOffer('Navy satin maxi skirt')),
  ).toBeTruthy();
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: wardrobe.length.rename }));
  });
  await waitFor(() => expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(2));
  expect(calls.filter((c) => c.method === 'PATCH')[1]?.body).toEqual({
    label: 'Navy satin maxi skirt',
  });
  expect(await screen.findByText(wardrobe.length.renamed)).toBeTruthy();
});

test('a name with no length word is left alone: the length saves and nothing is offered', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: skirt({ label: 'Navy satin skirt', length: 'midi' }),
    [`PATCH /wardrobe/items/${PIECE_ID}`]: skirt({ label: 'Navy satin skirt', length: 'ankle' }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(
    await screen.findByRole('button', {
      name: `${wardrobe.piece.rows.length}: ${wardrobe.length.choices.midi}`,
    }),
  );
  await fireEvent.press(await screen.findByRole('button', { name: wardrobe.length.choices.ankle }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ length: 'ankle' });
  expect(
    await screen.findByRole('button', {
      name: `${wardrobe.piece.rows.length}: ${wardrobe.length.choices.ankle}`,
    }),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: wardrobe.length.rename })).toBeNull();
});

test('Not set clears her length', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: skirt({ length: 'midi' }),
    [`PATCH /wardrobe/items/${PIECE_ID}`]: skirt({ length: null }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(
    await screen.findByRole('button', {
      name: `${wardrobe.piece.rows.length}: ${wardrobe.length.choices.midi}`,
    }),
  );
  await fireEvent.press(await screen.findByRole('button', { name: wardrobe.length.clear }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ length: null });
  expect(screen.queryByRole('button', { name: wardrobe.length.rename })).toBeNull();
});

// Launch audit, 4 Dec: a delete that failed said "Robes couldn't add those photos."
test('a piece that could not be removed says so', async () => {
  mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`DELETE /wardrobe/items/${PIECE_ID}`]: errorReply(500, 'internal'),
    'GET /wardrobe/items': { items: [piece()], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(await screen.findByTestId('delete-piece'));
  await fireEvent.press(await screen.findByRole('button', { name: wardrobe.piece.deleteConfirm }));
  expect(await screen.findByText(wardrobe.deleteFailed)).toBeTruthy();
  expect(screen.queryByText(wardrobe.addFailed)).toBeNull();
});

const SCARF_ID = '77777777-7777-4777-8777-777777777777';

test('the list is the shared piece row: its wears or New, the brand beneath, and its search', async () => {
  const calls = mockFetch({
    'GET /me': ME,
    'GET /wardrobe/summary': {
      total: 2,
      categories: [
        { category: 'Outerwear', count: 1 },
        { category: 'Accessories', count: 1 },
      ],
    },
    'GET /wardrobe/items': (_: RequestInit, url: string) =>
      url.includes('category=Accessories')
        ? {
            items: [
              piece({
                id: SCARF_ID,
                label: 'Silk scarf',
                category: 'Accessories',
                categoryL2: null,
              }),
            ],
            nextCursor: null,
            total: 1,
          }
        : {
            items: [
              piece({ brand: 'Toteme', wearCount: 6 }),
              piece({
                id: SCARF_ID,
                label: 'Silk scarf',
                category: 'Accessories',
                categoryL2: null,
              }),
            ],
            nextCursor: null,
            total: 2,
          },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ brand: 'Toteme', heroPosition: 1 }),
  });
  await renderWithApi(<WardrobeView />);
  expect(await screen.findByText('Camel wool coat')).toBeTruthy();
  // The wears behind the calendar at the right, "New" before the first (canvas 3b, §7.2).
  expect(screen.getByLabelText(wardrobe.card.worn(6))).toBeTruthy();
  expect(screen.getByText('6')).toBeTruthy();
  expect(screen.getByLabelText(wardrobe.card.neverWorn)).toBeTruthy();
  expect(screen.getByText(wardrobe.card.new)).toBeTruthy();
  // The brand is its own line under the name; a row carries no star.
  expect(screen.getByText('Toteme')).toBeTruthy();
  expect(screen.queryByRole('button', { name: wardrobe.card.star('Camel wool coat') })).toBeNull();
  // The grid's tile carries it beside the text (Piece card design, 2 Dec): a favourite, said.
  await fireEvent.press(screen.getByRole('radio', { name: wardrobe.header.grid }));
  await fireEvent.press(
    await screen.findByRole('button', { name: wardrobe.card.star('Camel wool coat') }),
  );
  await waitFor(() =>
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ hero: true }),
  );
  expect(await screen.findByText(wardrobe.card.starred)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: wardrobe.header.list }));

  await fireEvent.press(await screen.findByRole('button', { name: 'Accessories 1' }));
  await waitFor(() => expect(calls.some((c) => c.url.includes('category=Accessories'))).toBe(true));
  // Her search narrows what's here at once, then goes to the server once she pauses (Robes MVP 3b).
  await fireEvent.press(screen.getByRole('button', { name: 'Accessories 1' }));
  await fireEvent.changeText(screen.getByLabelText(wardrobe.search.pieces), 'toteme');
  expect(screen.queryByText('Silk scarf')).toBeNull();
  expect(screen.getByText('Camel wool coat')).toBeTruthy();
  await waitFor(() => expect(calls.some((c) => c.url.includes('q=toteme'))).toBe(true));
});

test('the star in the piece’s bar files it to the Hero Rack', async () => {
  const calls = mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: piece({ heroPosition: 1 }),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(
    await screen.findByRole('button', { name: wardrobe.card.star('Camel wool coat') }),
  );
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ hero: true });
  expect(await screen.findByText(wardrobe.card.starred)).toBeTruthy();
});

test('a full Hero Rack says so', async () => {
  mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    [`PATCH /wardrobe/items/${PIECE_ID}`]: errorReply(409, 'conflict'),
    'GET /wardrobe/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await fireEvent.press(
    await screen.findByRole('button', { name: wardrobe.card.star('Camel wool coat') }),
  );
  expect(await screen.findByText(wardrobe.card.heroFull)).toBeTruthy();
});

test('grid | list switches the layout; the list swipes (or acts) to Delete, asked first, with Undo', async () => {
  let gone = false;
  const calls = mockFetch({
    'GET /me': ME,
    'GET /wardrobe/items': () =>
      gone
        ? { items: [], nextCursor: null, total: 0 }
        : { items: [piece()], nextCursor: null, total: 1 },
    [`DELETE /wardrobe/items/${PIECE_ID}`]: () => {
      gone = true;
      return { ok: true };
    },
  });
  await renderWithApi(<WardrobeView />);
  // The phone opens on the list, where a row carries Delete (R14: it asks, as the piece page does).
  const removeLabel = wardrobe.deletePiece('Camel wool coat');
  expect(await screen.findByRole('button', { name: removeLabel })).toBeTruthy();
  expect(screen.getByText(wardrobe.card.swipeDelete)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: wardrobe.header.grid }));
  expect(screen.queryByRole('button', { name: removeLabel })).toBeNull();
  // The grid's tile is held for its menu (iOS): Delete piece asks first, and Cancel keeps it.
  const tile = await screen.findByTestId(`piece-tile-${PIECE_ID}`);
  expect(tile.props.accessibilityActions).toEqual([
    { name: 'delete', label: wardrobe.card.menu.delete },
  ]);
  await act(() => tile.props.onAccessibilityAction({ nativeEvent: { actionName: 'delete' } }));
  expect(await screen.findByText(wardrobe.piece.deleteTitle)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.piece.cancel }));
  await fireEvent.press(screen.getByRole('radio', { name: wardrobe.header.list }));
  // Cancel keeps the piece.
  await fireEvent(screen.getByRole('button', { name: removeLabel }), 'press');
  expect(await screen.findByText(wardrobe.piece.deleteTitle)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.piece.cancel }));
  expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  await fireEvent(screen.getByRole('button', { name: removeLabel }), 'press');
  await fireEvent.press(await screen.findByRole('button', { name: wardrobe.piece.deleteConfirm }));
  expect(await screen.findByText(wardrobe.deleted)).toBeTruthy();
  await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  expect(screen.queryByText('Camel wool coat')).toBeNull();
  expect(await screen.findByText(wardrobe.empty.title)).toBeTruthy();
});

test('the filter sheet applies live: a colour family and a season narrow the grid; Clear undoes them', async () => {
  const calls = mockFetch({
    'GET /me': ME,
    'GET /wardrobe/summary': {
      total: 1,
      categories: [{ category: 'Outerwear', count: 1 }],
      brands: [],
      wearFor: [],
    },
    'GET /wardrobe/items': (_: RequestInit, url: string) =>
      url.includes('seasons=spring')
        ? { items: [], nextCursor: null, total: 0 }
        : { items: [piece()], nextCursor: null, total: 1 },
  });
  await renderWithApi(<WardrobeView />);
  await fireEvent.press(await screen.findByRole('button', { name: ui.filter }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Neutrals' }));
  await waitFor(() =>
    expect(calls.some((c) => c.url.includes('colourFamilies=neutrals'))).toBe(true),
  );
  await fireEvent.press(await screen.findByRole('button', { name: filters.seasons.spring }));
  await waitFor(() => expect(calls.some((c) => c.url.includes('seasons=spring'))).toBe(true));
  // The one button reads what the filters leave, and closes the sheet.
  await fireEvent.press(await screen.findByRole('button', { name: filters.showPieces(0) }));
  expect(await screen.findByText(wardrobe.filter.nothing)).toBeTruthy();
  // Two filters on: the Filter button says so.
  expect(screen.getByRole('button', { name: `${ui.filter} 2` })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.filter.showEverything }));
  expect(await screen.findByText('Camel wool coat')).toBeTruthy();
});

test('the filter sheet refines by what she wears it for and by one brand from the select', async () => {
  const calls = mockFetch({
    'GET /me': ME,
    'GET /wardrobe/summary': {
      total: 1,
      categories: [{ category: 'Outerwear', count: 1 }],
      brands: ['Toteme'],
      wearFor: ['Skiing'],
    },
    'GET /wardrobe/items': { items: [piece()], nextCursor: null, total: 1 },
  });
  await renderWithApi(<WardrobeView />);
  await fireEvent.press(await screen.findByRole('button', { name: ui.filter }));
  expect(await screen.findByText(filters.wearFor)).toBeTruthy();
  // Only the tags on her pieces: a default none of them carries is not offered.
  expect(screen.queryByRole('button', { name: 'Weekend' })).toBeNull();
  await fireEvent.press(await screen.findByRole('button', { name: 'Skiing' }));
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.filter.brand }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Toteme' }));
  await waitFor(() =>
    expect(
      calls.some((c) => c.url.includes('wearFor=Skiing') && c.url.includes('brand=Toteme')),
    ).toBe(true),
  );
  // The chips count under the sheet's picks: the summary is asked with them, the category aside.
  await waitFor(() =>
    expect(
      calls.some((c) => c.path.endsWith('/wardrobe/summary') && c.url.includes('brand=Toteme')),
    ).toBe(true),
  );
});

test('Owned · Wishlist · Shop, and no receipt card on the page while a receipt waits', async () => {
  const entry = {
    id: '00000000-0000-4000-8000-0000000000e1',
    source: 'receipt',
    retailer: 'Zara',
    subject: null,
    receivedAt: '2026-10-01T09:00:00.000Z',
    items: [
      { index: 0, label: 'Wool coat', brand: null, price: null, currency: null, sourceUrl: null },
      { index: 1, label: 'Silk scarf', brand: null, price: null, currency: null, sourceUrl: null },
    ],
  };
  mockFetch({
    'GET /me': ME,
    'GET /wardrobe/summary': {
      total: 2,
      categories: [
        { category: 'Outerwear', count: 1 },
        { category: 'Other', count: 1 },
      ],
    },
    'GET /wardrobe/items': { items: [piece()], nextCursor: null, total: 2 },
    'GET /inbox': { items: [entry], count: 2 },
  });
  await renderWithApi(<WardrobeView />);
  expect(await screen.findByLabelText(wardrobe.search.pieces)).toBeTruthy();
  // Owned · Wishlist · Shop (Front Door PRD rev 3 §7.1): Shop stands disabled; no Inbox tab.
  const tabs = screen.getAllByRole('tab').map((r) => r.props.accessibilityLabel);
  expect(tabs).toEqual([
    wardrobe.segments.owned,
    wardrobe.segments.wishlist,
    wardrobe.segments.shop,
  ]);
  expect(
    screen.getByRole('tab', { name: wardrobe.segments.shop }).props.accessibilityState.disabled,
  ).toBe(true);
  // The category chips carry their counts; "Other" isn't a chip, its pieces stay under All.
  expect(screen.getByRole('button', { name: 'Outerwear 1' })).toBeTruthy();
  expect(screen.getByRole('button', { name: `${filters.all} 2` })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Other/ })).toBeNull();

  // Waiting receipts are the bell's news, never a card on the page (Annie, 9 Nov).
  expect(screen.queryByText(you.receipts.review(2))).toBeNull();
});

test('an old Inbox link opens the Inbox', async () => {
  mockFetch({
    'GET /me': ME,
    'GET /wardrobe/summary': { total: 1, categories: [{ category: 'Outerwear', count: 1 }] },
    'GET /wardrobe/items': { items: [piece()], nextCursor: null, total: 1 },
    'GET /inbox': { items: [], count: 0 },
  });
  mockParams.segment = 'inbox';
  try {
    await renderWithApi(<WardrobeView />);
    expect(await screen.findByLabelText(wardrobe.search.pieces)).toBeTruthy();
    expect(mockRouter.push).toHaveBeenCalledWith('/wardrobe/inbox');
  } finally {
    delete mockParams.segment;
  }
});

// The photograph's disc is the twin's (Annie, 19 Nov): it opens the piece camera, one piece per
// photo, her photos in reach; never the legacy camera-or-library list.
test("the photo's disc opens the piece camera", async () => {
  mockFetch({
    [`GET /wardrobe/items/${PIECE_ID}`]: piece(),
    [`GET /wardrobe/items/${PIECE_ID}/wears`]: { items: [], undated: 0 },
    'GET /wardrobe/items': { items: [], nextCursor: null },
    'GET /me/consents': AGREED,
  });
  const { queryClient } = await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await waitFor(() =>
    expect(queryClient.getQueryData(queryKeys.call('me.consents.get'))).toBeDefined(),
  );
  await fireEvent.press(await screen.findByRole('button', { name: wardrobe.piece.changePhoto }));
  expect(await screen.findByText(wardrobe.piece.camera.hint)).toBeTruthy();
  expect(screen.getByLabelText(wardrobe.piece.camera.photos)).toBeTruthy();
  expect(screen.queryByText(wardrobe.add.doors.cameraRoll)).toBeNull();
});

// The Add pieces sheet over the Wardrobe, closing as its own parent would close it.
function AddSheet() {
  const [open, setOpen] = useState(true);
  return <AddPiecesSheet open={open} onClose={() => setOpen(false)} />;
}

// App Store 5.1.2(i): Photo asks for her yes to Google Gemini once the sheet has gone, then the
// camera opens.
test('Add pieces: Photo asks for her yes before the camera, then opens it', async () => {
  const calls = mockFetch({
    'GET /me/consents': { ...AGREED, ai_processing: null },
    'POST /me/consents': AGREED,
    'GET /inbox': { items: [], count: 0, counts: { inbox: 0, added: 0, discarded: 0 } },
  });
  const { queryClient } = await renderWithApi(<AddSheet />);
  await waitFor(() =>
    expect(queryClient.getQueryData(queryKeys.call('me.consents.get'))).toBeDefined(),
  );
  await fireEvent.press(screen.getByTestId('add-sheet-photo'));
  expect(await screen.findByTestId('ai-consent')).toBeTruthy();
  expect(mockRouter.push).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('checkbox', { name: consent.aiAgree }));
  await act(async () => {
    await fireEvent.press(screen.getByTestId('ai-consent-agree'));
  });
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
    source: 'ios',
    consents: { ai_processing: true },
  });
  // Two sheets go before the camera: Add pieces, then the Agree sheet.
  await waitFor(
    () =>
      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/wardrobe/camera',
        params: { to: 'wardrobe' },
      }),
    { timeout: 3000 },
  );
});

test('Add pieces: with her yes given, From receipt opens the Receipts at once', async () => {
  mockFetch({
    'GET /me/consents': AGREED,
    'GET /inbox': { items: [], count: 0, counts: { inbox: 0, added: 0, discarded: 0 } },
  });
  const { queryClient } = await renderWithApi(<AddSheet />);
  await waitFor(() =>
    expect(queryClient.getQueryData(queryKeys.call('me.consents.get'))).toBeDefined(),
  );
  await fireEvent.press(screen.getByTestId('add-sheet-receipt'));
  // The tile sheet goes first, then the door opens: no Agree sheet on the way. Pushed while the
  // sheet was still leaving, the Receipts never showed over a draft look and the draft's × and
  // Home's Create stopped answering (Abby, TestFlight 0.10.0, 11 Dec).
  expect(mockRouter.push).not.toHaveBeenCalled();
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/wardrobe/inbox'));
  expect(screen.queryByTestId('ai-consent')).toBeNull();
});

test('Add pieces: a link is read once the sheet has gone', async () => {
  mockFetch({
    'GET /me/consents': AGREED,
    'GET /inbox': { items: [], count: 0, counts: { inbox: 0, added: 0, discarded: 0 } },
  });
  await renderWithApi(<AddSheet />);
  await fireEvent.press(screen.getByTestId('add-sheet-link'));
  await fireEvent.changeText(screen.getByTestId('add-sheet-url'), 'https://shop.test/coat');
  await fireEvent.press(screen.getByTestId('add-sheet-read'));
  expect(mockRouter.push).not.toHaveBeenCalled();
  await waitFor(() =>
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/wardrobe/link',
      params: { to: 'wardrobe', url: 'https://shop.test/coat' },
    }),
  );
});

// Annie, 17 Dec 2026 (0.11.0): a replaced photo showed, then the page came back to the hanger and
// stayed there: the picked photo and the refresh both lived in the page she had left.
test('a replaced photo still rendering holds its place when the page is opened again', async () => {
  const image = (assetId: string, status: 'pending' | 'ready') => ({
    assetId,
    status,
    width: null,
    height: null,
    blurhash: null,
    renditions:
      status === 'ready'
        ? [{ width: 1080, avif: 'https://m.test/new.avif', webp: 'https://m.test/new.webp' }]
        : [],
  });
  const picked = '88888888-8888-4888-8888-888888888881';
  const unseen = '88888888-8888-4888-8888-888888888882';
  let current = image(picked, 'pending');
  mockFetch({
    'GET /me': ME,
    [`GET /wardrobe/items/${PIECE_ID}`]: () => piece({ image: current }),
    'GET /looks': { items: [], nextCursor: null },
  });
  const shows = (uri: string) => JSON.stringify(screen.toJSON()).includes(uri);
  rememberPreview(picked, 'file:///picked.jpg');

  const first = await renderWithApi(<PieceDetail id={PIECE_ID} />);
  await waitFor(() => expect(shows('file:///picked.jpg')).toBe(true));
  expect(screen.queryByTestId('no-photo')).toBeNull();
  // It refreshes by itself until the renditions land.
  current = image(picked, 'ready');
  await waitFor(() => expect(shows('https://m.test/new.webp')).toBe(true), { timeout: 5000 });
  await first.unmount();

  // After a restart there is no local copy: a photo on its way is a skeleton, never the hanger.
  current = image(unseen, 'pending');
  await renderWithApi(<PieceDetail id={PIECE_ID} />);
  expect(await screen.findByTestId('piece-photo')).toBeTruthy();
  expect(screen.queryByTestId('no-photo')).toBeNull();
});
