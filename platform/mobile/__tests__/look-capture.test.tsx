import { lookbook, ui, wardrobe } from '@robes/copy';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { LookCapture } from '../src/features/capture/LookCapture';
import { DraftLook } from '../src/features/looks/DraftLook';
import { handFoundWish } from '../src/features/looks/found-wish';
import { errorReply, mockAgreed as mockFetch, renderWithApi } from './support/api';
import { ASSET_ID, JOB_ID, LOOK_ID, look, piece } from './support/fixtures';
import { mockRouter } from './support/router';

jest.mock('expo-router', () => jest.requireActual('./support/router').mockRouterModule);
jest.mock('../src/lib/auth-client', () => ({ authClient: { getCookie: () => null } }));
jest.mock('expo-image-picker', () => ({
  getCameraPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

const mockTakePicture = jest.fn(async () => ({
  uri: 'file:///tmp/look.jpg',
  width: 1200,
  height: 1600,
  format: 'jpg' as const,
}));
let mockGranted = true;
let mockCanAsk = true;
let mockFacing: string | undefined;
jest.mock('expo-camera', () => {
  const { useEffect } = require('react');
  const request = jest.fn(async () => ({ granted: mockGranted }));
  return {
    useCameraPermissions: () => [{ granted: mockGranted, canAskAgain: mockCanAsk }, request],
    // The preview renders nothing here; it hands back the shutter's ref and reports itself ready.
    CameraView: ({
      ref,
      facing,
      onCameraReady,
    }: {
      ref?: { current: unknown };
      facing?: string;
      onCameraReady?: () => void;
    }) => {
      mockFacing = facing;
      useEffect(() => {
        if (ref) ref.current = { takePictureAsync: mockTakePicture };
        onCameraReady?.();
      });
      return null;
    },
  };
});

const copy = lookbook.draftLook.capture;
const cam = copy.camera;
const DAY = '2026-11-10';
const PICKED = { uri: 'file:///tmp/library.jpg', mimeType: 'image/jpeg', width: 900, height: 1200 };
const SHOES = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const crop = (i: number) => `cccccccc-cccc-4ccc-8ccc-cccccccccc0${i}`;
const PHOTO = {
  assetId: ASSET_ID,
  status: 'ready' as const,
  width: 800,
  height: 1000,
  blurhash: null,
  renditions: [{ width: 320, avif: 'http://m.test/320.avif', webp: 'http://m.test/320.webp' }],
};

const captured = (overrides: Parameters<typeof look>[0] = {}) =>
  look({
    status: 'draft',
    source: 'capture',
    timesWorn: 0,
    lastWornOn: null,
    pieces: [],
    proposals: [],
    record: 'photo',
    ...overrides,
  });

const UPLOAD = {
  'POST /uploads': {
    assetId: ASSET_ID,
    upload: {
      method: 'PUT',
      url: 'http://minio.test/put',
      headers: { 'content-type': 'image/jpeg' },
      expiresAt: '2026-11-10T11:00:00.000Z',
    },
  },
  'PUT /put': {},
  [`POST /uploads/${ASSET_ID}/complete`]: {
    id: ASSET_ID,
    kind: 'look_photo',
    status: 'pending',
    width: null,
    height: null,
    blurhash: null,
    master: null,
    renditions: [],
  },
};

function readPiece(index: number, label: string, category: string, over: object = {}) {
  return {
    index,
    label,
    category,
    categoryL2: null,
    categoryL3: null,
    color: null,
    brand: null,
    notes: null,
    colourShade: null,
    colourExtra: [],
    print: null,
    material: null,
    box: { x: 0.3, y: 0.1 + index * 0.3, w: 0.4, h: 0.2 },
    match: null,
    cropAssetId: crop(index),
    ...over,
  };
}
const READ = [
  readPiece(0, 'Cropped sweatshirt', 'Tops'),
  readPiece(1, 'Leggings', 'Bottoms'),
  readPiece(2, 'Running trainers', 'Shoes', { match: { pieceId: SHOES, confidence: 0.8 } }),
];
const shoes = piece({
  id: SHOES,
  label: 'White running shoes',
  category: 'Shoes',
  categoryL2: 'Trainers',
  image: null,
});

// The draft as the server holds it: every write to the rack comes back as the look.
function draftRoutes(start = captured()) {
  let current = start;
  return {
    'GET /looks': { items: [], nextCursor: null },
    'GET /me/model': null,
    'GET /today': { date: DAY, hour: 9, firstName: null, today: [], diary: null },
    'GET /wardrobe/summary': { total: 1, categories: [{ category: 'Shoes', count: 1 }] },
    'GET /wardrobe/items': { items: [shoes], nextCursor: null },
    'GET /wishlist/items': { items: [], nextCursor: null },
    [`GET /looks/${LOOK_ID}`]: () => current,
    [`PATCH /looks/${LOOK_ID}`]: (init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as {
        pieces?: Array<{ pieceId: string }>;
        proposals?: unknown[];
      };
      current = captured({
        ...current,
        pieces: (body.pieces ?? []).map(() => ({ piece: shoes, slot: null, role: null })),
        proposals: (body.proposals ?? current.proposals) as never,
        updatedAt: new Date(Date.parse(current.updatedAt) + 1000).toISOString(),
      });
      return current;
    },
    [`POST /looks/${LOOK_ID}/pieces/find`]: { jobId: JOB_ID, status: 'queued' },
    [`GET /jobs/${JOB_ID}`]: {
      id: JOB_ID,
      kind: 'wardrobe_pieces',
      status: 'succeeded',
      stage: 'text',
      output: { assetId: ASSET_ID, noItemDetected: false, readPieces: READ },
      error: null,
      cancelRequested: false,
      createdAt: '2026-11-10T10:00:00.000Z',
      updatedAt: '2026-11-10T10:00:00.000Z',
      finishedAt: '2026-11-10T10:00:01.000Z',
    },
  };
}

beforeEach(() => {
  mockGranted = true;
  mockCanAsk = true;
  jest.clearAllMocks();
});

test('the rear camera with its hint; a shot goes to review, Retake and back come back', async () => {
  mockFetch(UPLOAD);
  await renderWithApi(<LookCapture day={DAY} />);
  expect(screen.getByText(cam.hint)).toBeTruthy();
  expect(mockFacing).toBe('back');
  await fireEvent.press(screen.getByRole('button', { name: cam.shutter }));
  expect(await screen.findByTestId('capture-review')).toBeTruthy();
  // A shot fills the screen, as the viewfinder did.
  expect(screen.getByTestId('capture-still').props.contentFit).toBe('cover');
  expect(screen.getByText(cam.reviewNote)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: cam.retake }));
  expect(await screen.findByText(cam.hint)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: cam.shutter }));
  await fireEvent.press(await screen.findByRole('button', { name: cam.back }));
  expect(await screen.findByTestId('capture-camera')).toBeTruthy();
  // Close leaves with nothing kept.
  await fireEvent.press(screen.getByRole('button', { name: cam.close }));
  expect(mockRouter.back).toHaveBeenCalled();
});

test('Use photo uploads it, makes the draft that carries it, and opens the draft for the day', async () => {
  const calls = mockFetch({ ...UPLOAD, 'POST /looks': captured() });
  await renderWithApi(<LookCapture day={DAY} />);
  await fireEvent.press(screen.getByRole('button', { name: cam.shutter }));
  await fireEvent.press(await screen.findByRole('button', { name: cam.use }));
  await waitFor(() =>
    expect(mockRouter.replace).toHaveBeenCalledWith(`/looks/draft/${LOOK_ID}?day=${DAY}`),
  );
  expect(calls.find((c) => c.path.endsWith('/uploads'))?.body).toMatchObject({
    kind: 'look_photo',
  });
  expect(calls.find((c) => c.method === 'POST' && c.path.endsWith('/looks'))?.body).toEqual({
    status: 'draft',
    pieces: [],
    photoAssetId: ASSET_ID,
  });
});

test('a photo that could not be kept says so and stays on review', async () => {
  mockFetch({ ...UPLOAD, 'POST /looks': errorReply(500, 'internal') });
  await renderWithApi(<LookCapture day={null} />);
  await fireEvent.press(screen.getByRole('button', { name: cam.shutter }));
  await fireEvent.press(await screen.findByRole('button', { name: cam.use }));
  expect(await screen.findByText(cam.failed)).toBeTruthy();
  expect(screen.getByTestId('capture-review')).toBeTruthy();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

test('a refused camera says how to allow it; her photos still work', async () => {
  mockGranted = false;
  mockCanAsk = false;
  mockFetch(UPLOAD);
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValueOnce({ canceled: false, assets: [PICKED] } as never);
  await renderWithApi(<LookCapture day={null} />);
  expect(screen.getByText(cam.denied)).toBeTruthy();
  expect(screen.getByRole('button', { name: cam.shutter })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: cam.photos }));
  expect(await screen.findByTestId('capture-review')).toBeTruthy();
  // A photo from her library is shown whole, never cropped to the screen (a tester, 12 Dec).
  expect(screen.getByTestId('capture-still').props.contentFit).toBe('contain');
});

// 01 (Edit look redesign, 1 Dec): one dashed card under the tabs, optional; she can leave at any
// time and the look keeps her photo.
test('a draft from her photo: the Find the pieces card, optional, and no Skip', async () => {
  const calls = mockFetch(draftRoutes(captured({ photo: PHOTO, image: PHOTO })));
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  expect(await screen.findByTestId('capture-rack-ask')).toBeTruthy();
  expect(screen.getByText(copy.card.title)).toBeTruthy();
  expect(screen.getByText(copy.card.eyebrow)).toBeTruthy();
  expect(screen.getByText(copy.card.later)).toBeTruthy();
  expect(screen.queryByTestId('capture-skip')).toBeNull();
  // The photograph and its rack: no prompt card, no Generate.
  expect(screen.queryByTestId('styling-card')).toBeNull();
  expect(screen.queryByTestId('prompt-send')).toBeNull();
  expect(calls.some((c) => c.path.endsWith('/pieces/find'))).toBe(false);
});

test('an untouched photo closes without a question and keeps the look', async () => {
  const onClose = jest.fn();
  const calls = mockFetch({ ...draftRoutes(), [`DELETE /looks/${LOOK_ID}`]: { ok: true } });
  await renderWithApi(<DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={onClose} />);
  await screen.findByTestId('capture-rack-ask');
  await fireEvent.press(screen.getByTestId('draft-close'));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(copy.discard.title)).toBeNull();
  expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
});

// in the toast.
test('Find the pieces: a row per piece, each its hanger +; Looks like your… links in one tap; a swipe has Undo', async () => {
  const calls = mockFetch(draftRoutes());
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  expect(await screen.findByTestId('capture-rack-rack')).toBeTruthy();
  expect(screen.getByText('Cropped sweatshirt')).toBeTruthy();
  expect(screen.getByText('Leggings')).toBeTruthy();
  expect(screen.getByText('Running trainers')).toBeTruthy();
  // No brand known: "From your photo". One hanger + per row; the trainers look like hers.
  expect(screen.getAllByText(copy.row.fromPhoto)).toHaveLength(3);
  expect(screen.getAllByTestId(/^capture-file-/)).toHaveLength(3);
  expect(screen.getByText(copy.row.looksLike)).toBeTruthy();
  const written = () =>
    calls.filter((c) => c.method === 'PATCH').at(-1)?.body as {
      pieces: Array<{ pieceId: string }>;
      proposals: Array<{ name: string; capture: { readId: string; index: number } }>;
    };
  await waitFor(() => expect(written()?.proposals).toHaveLength(3));
  expect(written().proposals[2]?.capture).toMatchObject({ readId: JOB_ID, index: 2 });

  // The tick on Looks like your… files the row as her piece.
  await fireEvent.press(
    screen.getByRole('button', { name: copy.row.isMine('White running shoes') }),
  );
  await waitFor(() => expect(written().pieces).toEqual([{ pieceId: SHOES, role: null }]));
  expect(written().proposals.map((p) => p.name)).toEqual(['Cropped sweatshirt', 'Leggings']);
  expect(await screen.findByText('White running shoes')).toBeTruthy();
  expect(screen.queryByText('Running trainers')).toBeNull();

  // A swipe takes a row off the look; Undo in the toast puts it back.
  await fireEvent.press(
    screen.getByRole('button', { name: lookbook.rack.remove('Cropped sweatshirt') }),
  );
  expect(await screen.findByText(copy.sheet.removed)).toBeTruthy();
  expect(screen.queryByText('Cropped sweatshirt')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: ui.undo }));
  expect(await screen.findByText('Cropped sweatshirt')).toBeTruthy();
  await waitFor(() => expect(written().proposals).toHaveLength(2));
});

// Annie, 1 Dec: the read takes up to a minute, so the photo says what Robes is doing (design 02).
test('while the pieces are found, the photo says Finding the pieces and the rows name them', async () => {
  mockFetch({
    ...draftRoutes(),
    [`GET /jobs/${JOB_ID}`]: {
      id: JOB_ID,
      kind: 'wardrobe_pieces',
      status: 'running',
      stage: 'text',
      output: { foundPieces: [{ label: 'Cream fringe knit', category: 'Tops' }] },
      error: null,
      cancelRequested: false,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
      finishedAt: null,
    },
  });
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  expect(await screen.findByText(lookbook.draft.findingPieces)).toBeTruthy();
  // Edit look redesign 02: a row names its piece as soon as the read does.
  expect(await screen.findByText('Cream fringe knit')).toBeTruthy();
  expect(screen.getAllByTestId('capture-finding-named')).toHaveLength(1);
});

// Annie, 27 Nov (ported from PR 281): × says it isn't that one, and her next likeliest piece, when
// the read kept one, takes its place.
test('× on Looks like your… offers her next likeliest piece', async () => {
  const BOOTS = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const boots = piece({ id: BOOTS, label: 'Grey trail runners', category: 'Shoes', image: null });
  const routes = draftRoutes();
  const job = routes[`GET /jobs/${JOB_ID}`] as { output: { readPieces: unknown[] } };
  mockFetch({
    ...routes,
    'GET /wardrobe/items': { items: [shoes, boots], nextCursor: null },
    [`GET /jobs/${JOB_ID}`]: {
      ...job,
      output: {
        ...job.output,
        readPieces: [
          READ[0],
          READ[1],
          readPiece(2, 'Running trainers', 'Shoes', {
            match: { pieceId: SHOES, confidence: 0.8 },
            alsoMatches: [BOOTS],
          }),
        ],
      },
    },
  });
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  await screen.findByTestId('capture-rack-rack');
  await fireEvent.press(
    await screen.findByRole('button', { name: copy.row.notMine('White running shoes') }),
  );
  expect(await screen.findByText('Grey trail runners')).toBeTruthy();
  expect(screen.getByRole('button', { name: copy.row.isMine('Grey trail runners') })).toBeTruthy();
});

test('× on Looks like your… hides the suggestion and files nothing', async () => {
  const calls = mockFetch(draftRoutes());
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  await screen.findByTestId('capture-rack-rack');
  await fireEvent.press(
    screen.getByRole('button', { name: copy.row.notMine('White running shoes') }),
  );
  expect(screen.queryByText(copy.row.looksLike)).toBeNull();
  expect(screen.getByText('Running trainers')).toBeTruthy();
  expect(
    calls.some(
      (c) => c.method === 'PATCH' && ((c.body as { pieces?: unknown[] }).pieces?.length ?? 0) > 0,
    ),
  ).toBe(false);
});

// D1 (Annie, 26 Nov): her model wears every piece found, nothing filed. Edit look redesign
// (1 Dec): it is drawn only when she taps the pill on the image.
const RENDER = { [`POST /looks/${LOOK_ID}/render`]: { jobId: JOB_ID, status: 'queued' } };
const renders = (calls: ReturnType<typeof mockFetch>) =>
  calls.filter((c) => c.method === 'POST' && c.path.endsWith(`/looks/${LOOK_ID}/render`));

test('the pieces found on a captured draft wait for Dress your model, then dress her once, nothing filed', async () => {
  const calls = mockFetch({ ...draftRoutes(), ...RENDER });
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  await screen.findByTestId('capture-rack-rack');
  await act(() => new Promise((r) => setTimeout(r, 1500)));
  expect(renders(calls)).toHaveLength(0);
  await fireEvent.press(await screen.findByTestId('model-pill-dress'));
  await waitFor(() => expect(renders(calls)).toHaveLength(1));
  // Her model takes the frame as it lands: it becomes the record (Annie, 1 Dec).
  await waitFor(() =>
    expect(
      calls.some((c) => c.method === 'PATCH' && (c.body as { record?: string }).record === 'model'),
    ).toBe(true),
  );
  // The rack holding every found piece was written before the picture was asked for.
  const draw = calls.indexOf(renders(calls)[0] as never);
  const write = calls.findIndex(
    (c) => c.method === 'PATCH' && (c.body as { proposals?: unknown[] }).proposals?.length === 3,
  );
  expect(write).toBeGreaterThanOrEqual(0);
  expect(write).toBeLessThan(draw);
  expect(calls.some((c) => c.path.includes('/wardrobe/') && c.method === 'POST')).toBe(false);
});

// Annie, 26 Nov: filing a found piece keeps the picture current (the server carries it), and any
// other change after the first picture dresses her model exactly as on a draft built by hand.
test('after its first picture a change raises Update model; filing raises nothing', async () => {
  const routes = draftRoutes();
  const patch = routes[`PATCH /looks/${LOOK_ID}`] as (init: RequestInit) => ReturnType<typeof look>;
  let drawn = false;
  let last = captured();
  const calls = mockFetch({
    ...routes,
    [`GET /looks/${LOOK_ID}`]: () => last,
    [`PATCH /looks/${LOOK_ID}`]: (init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { filed?: unknown[] };
      last = {
        ...patch(init),
        onModel: drawn ? 'ready' : null,
        pictureStale: drawn && !body.filed,
      };
      return last;
    },
    [`POST /looks/${LOOK_ID}/render`]: () => {
      drawn = true;
      last = { ...last, onModel: 'ready' };
      return { jobId: JOB_ID, status: 'queued' };
    },
  });
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  await screen.findByTestId('capture-rack-rack');
  await fireEvent.press(await screen.findByTestId('model-pill-dress'));
  await waitFor(() => expect(renders(calls)).toHaveLength(1));
  const found = calls.find(
    (c) => c.method === 'PATCH' && (c.body as { proposals?: unknown[] }).proposals?.length === 3,
  )?.body as { proposals: Array<{ key: string; name: string }> };
  const trainers = found.proposals.find((p) => p.name === 'Running trainers')?.key;

  // Matched to her shoes: the write says what was filed, and the model is not drawn again.
  await fireEvent.press(
    screen.getByRole('button', { name: copy.row.isMine('White running shoes') }),
  );
  await waitFor(() =>
    expect(calls.filter((c) => c.method === 'PATCH').at(-1)?.body).toMatchObject({
      pieces: [{ pieceId: SHOES, role: null }],
      filed: [{ from: trainers, to: SHOES }],
    }),
  );
  await act(() => new Promise((r) => setTimeout(r, 1500)));
  expect(renders(calls)).toHaveLength(1);
  expect(screen.queryByTestId('model-pill-update')).toBeNull();

  // A found piece taken off is a change: Update model shows, and draws only when she taps it.
  await fireEvent.press(
    screen.getByRole('button', { name: lookbook.rack.remove('Cropped sweatshirt') }),
  );
  await fireEvent.press(await screen.findByTestId('model-pill-update'));
  await waitFor(() => expect(renders(calls)).toHaveLength(2), { timeout: 4000 });
});

test('a captured photo whose pieces are never found is never drawn', async () => {
  const calls = mockFetch({
    ...draftRoutes(captured({ photo: PHOTO, image: PHOTO })),
    ...RENDER,
    [`POST /looks/${LOOK_ID}/save`]: captured({ status: 'saved', photo: PHOTO, image: PHOTO }),
  });
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await screen.findByTestId('capture-rack-ask');
  await fireEvent.press(screen.getByTestId('draft-done'));
  await waitFor(() => expect(calls.some((c) => c.path.endsWith('/save'))).toBe(true));
  expect(renders(calls)).toHaveLength(0);
});

test('the pieces found on a saved look are kept at once and drawn only when she asks', async () => {
  const saved = captured({ status: 'saved', photo: PHOTO, image: PHOTO });
  const routes = draftRoutes(saved);
  const calls = mockFetch({
    ...routes,
    ...RENDER,
    [`PATCH /looks/${LOOK_ID}`]: (init: RequestInit) => ({
      ...(routes[`PATCH /looks/${LOOK_ID}`] as (i: RequestInit) => object)(init),
      status: 'saved',
    }),
  });
  await renderWithApi(<DraftLook id={LOOK_ID} presentation="saved" onClose={jest.fn()} />);
  await fireEvent.press(await screen.findByTestId('capture-find'));
  // On a saved look the found pieces join its own rack.
  expect(await screen.findByText('Cropped sweatshirt')).toBeTruthy();
  await waitFor(() =>
    expect(
      (calls.find((c) => c.method === 'PATCH')?.body as { proposals?: unknown[] } | undefined)
        ?.proposals,
    ).toHaveLength(3),
  );
  await act(() => new Promise((r) => setTimeout(r, 1500)));
  expect(renders(calls)).toHaveLength(0);
  // A saved look from her photo carries Dress your model too (Liberty, 17 Dec: the onboarding's
  // saved looks had none): tapped, her model is drawn once and takes the frame.
  await fireEvent.press(await screen.findByTestId('model-pill-dress'));
  await waitFor(() => expect(renders(calls)).toHaveLength(1));
  await waitFor(() =>
    expect(
      calls.some((c) => c.method === 'PATCH' && (c.body as { record?: string }).record === 'model'),
    ).toBe(true),
  );
});

// Liberty, 17 Dec: filing her found pieces on a saved look raised Update look, which redrew.
test('a found piece filed on a saved look is written at once and raises no Update look', async () => {
  const leggings = piece({ id: SHOES, label: 'Leggings', category: 'Bottoms' });
  const saved = captured({ status: 'saved', photo: PHOTO, image: PHOTO });
  const routes = draftRoutes(saved);
  const calls = mockFetch({
    ...routes,
    ...RENDER,
    [`PATCH /looks/${LOOK_ID}`]: (init: RequestInit) => ({
      ...(routes[`PATCH /looks/${LOOK_ID}`] as (i: RequestInit) => object)(init),
      status: 'saved',
    }),
    [`POST /wardrobe/photo-reads/${JOB_ID}/pieces`]: leggings,
    [`DELETE /wardrobe/items/${SHOES}`]: { id: SHOES, deleted: true },
  });
  await renderWithApi(<DraftLook id={LOOK_ID} presentation="saved" onClose={jest.fn()} />);
  await fireEvent.press(await screen.findByTestId('capture-find'));
  expect(await screen.findByText('Cropped sweatshirt')).toBeTruthy();
  const found = await waitFor(() => {
    const body = calls.find((c) => c.method === 'PATCH')?.body as
      | { proposals?: Array<{ key: string; name: string }> }
      | undefined;
    expect(body?.proposals).toHaveLength(3);
    return body?.proposals ?? [];
  });
  const key = found.find((p) => p.name === 'Leggings')?.key;
  await openSheet('Leggings');
  await fireEvent.press(screen.getByTestId('found-wardrobe'));
  expect(await screen.findByText(copy.sheet.added)).toBeTruthy();
  await waitFor(() =>
    expect(calls.filter((c) => c.method === 'PATCH').at(-1)?.body).toMatchObject({
      pieces: [{ pieceId: SHOES, role: null }],
      filed: [{ from: key, to: SHOES }],
    }),
  );
  expect(screen.queryByTestId('update-look')).toBeNull();
  expect(screen.getByTestId('model-pill-dress')).toBeTruthy();
  // Undo lets the piece go and puts the found row back, written at once too.
  await fireEvent.press(screen.getByRole('button', { name: ui.undo }));
  await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  await waitFor(() =>
    expect(
      (calls.filter((c) => c.method === 'PATCH').at(-1)?.body as { pieces?: unknown[] } | undefined)
        ?.pieces,
    ).toEqual([]),
  );
  expect(screen.queryByTestId('update-look')).toBeNull();
  expect(renders(calls)).toHaveLength(0);
});

// 03a, the found-piece sheet (Edit look redesign, 1 Dec): the hanger + opens it on the piece.
const openSheet = async (name: string) => {
  await fireEvent.press(await screen.findByRole('button', { name: copy.row.file(name) }));
  expect(await screen.findByTestId('found-sheet')).toBeTruthy();
};

test('Add to wardrobe files the found piece at once; Undo puts the row back and lets it go', async () => {
  const leggings = piece({ id: SHOES, label: 'Leggings', category: 'Bottoms' });
  const calls = mockFetch({
    ...draftRoutes(),
    [`POST /wardrobe/photo-reads/${JOB_ID}/pieces`]: leggings,
    [`DELETE /wardrobe/items/${SHOES}`]: { id: SHOES, deleted: true },
  });
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  await screen.findByTestId('capture-rack-rack');
  await openSheet('Leggings');
  await fireEvent.press(screen.getByTestId('found-wardrobe'));
  await waitFor(() =>
    expect(calls.find((c) => c.path.endsWith('/pieces'))?.body).toEqual({ index: 1 }),
  );
  expect(await screen.findByText(copy.sheet.added)).toBeTruthy();
  await waitFor(() =>
    expect(
      (calls.filter((c) => c.method === 'PATCH').at(-1)?.body as { pieces?: unknown[] } | undefined)
        ?.pieces,
    ).toEqual([{ pieceId: SHOES, role: null }]),
  );
  await fireEvent.press(screen.getByRole('button', { name: ui.undo }));
  await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  await waitFor(() => expect(screen.getAllByTestId(/^capture-row-/)).toHaveLength(3));
});

test('Swap for one of mine opens the swap picker on the row', async () => {
  mockFetch(draftRoutes());
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  await screen.findByTestId('capture-rack-rack');
  await openSheet('Leggings');
  await fireEvent.press(screen.getByTestId('found-swap'));
  expect(
    await screen.findByText(lookbook.draftLook.picker.swapTitle('Leggings'.toLowerCase())),
  ).toBeTruthy();
});

// Piece drawer design, 2 Dec: the head reads "{Category} · to find"; Shop this piece stands only
// while the Shop is open.
test('the found-piece sheet says what is to find, and has no Shop row while the Shop is shut', async () => {
  mockFetch(draftRoutes());
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  await screen.findByTestId('capture-rack-rack');
  await openSheet('Leggings');
  expect(screen.getByText(copy.sheet.toFind('Bottoms'))).toBeTruthy();
  expect(screen.getByTestId('found-wardrobe')).toBeTruthy();
  expect(screen.getByTestId('found-wishlist')).toBeTruthy();
  expect(screen.getByTestId('found-swap')).toBeTruthy();
  expect(screen.queryByTestId('found-shop')).toBeNull();
});

const SHOP_WISH = '77777777-7777-4777-8777-777777777777';
const shopItem = (id: string, name: string) => ({
  id,
  name,
  brand: 'COS',
  category: 'Bottoms',
  price: 89,
  currency: 'EUR',
  retailer: 'cos.com',
  url: `https://buy.trychannel3.com/${id}`,
  image: null,
});
const shopWish = (productId: string) => {
  const item = shopItem(productId, productId === 'p1' ? 'Flare leggings' : 'Stirrup leggings');
  return {
    id: productId === 'p1' ? SHOP_WISH : SHOP_WISH.replace(/7$/, '8'),
    label: item.name,
    category: 'Bottoms',
    categoryL2: null,
    categoryL3: null,
    color: null,
    brand: 'COS',
    note: null,
    price: 89,
    currency: 'EUR',
    size: null,
    sourceUrl: item.url,
    sourceLabel: 'cos.com',
    image: null,
    createdAt: '2026-12-02T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
  };
};
const shopRoutes = () => ({
  ...draftRoutes(),
  'GET /me/features': { trips: false, shop: true },
  'GET /shop/search': {
    items: [shopItem('p1', 'Flare leggings'), shopItem('p2', 'Stirrup leggings')],
  },
  'POST /shop/wishes': (init: RequestInit) =>
    shopWish((JSON.parse(String(init.body)) as { productId: string }).productId),
  [`DELETE /wishlist/items/${SHOP_WISH}`]: { ok: true },
});
const shopThis = async () => {
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  await screen.findByTestId('capture-rack-rack');
  await openSheet('Leggings');
  await fireEvent.press(await screen.findByTestId('found-shop'));
};
const ticked = (id: string) =>
  screen.getByTestId(`shop-pick-${id}`).props.accessibilityState.checked as boolean;

// Shop this piece (owner, 2 Dec): the picker opens as a swap for the row, on SHOP, with the piece
// described in the box and nothing sent; she sends as is or refines first.
test('Shop this piece opens the swap picker on SHOP, the box filled and not yet sent', async () => {
  const calls = mockFetch(shopRoutes());
  await shopThis();
  expect(
    await screen.findByText(lookbook.draftLook.picker.swapTitle('Leggings'.toLowerCase())),
  ).toBeTruthy();
  expect(
    screen.getByRole('tab', { name: wardrobe.segments.shop }).props.accessibilityState.selected,
  ).toBe(true);
  // The swap's own words on the box, the piece in it, the send ready with its arrow.
  expect(screen.getByLabelText(wardrobe.shop.swapLabel).props.value).toBe('Leggings bottoms');
  expect(screen.getByTestId('shop-send').props.accessibilityState.disabled).toBe(false);
  expect(calls.some((c) => c.path.endsWith('/shop/search'))).toBe(false);
  expect(screen.queryByText(wardrobe.shop.startWith)).toBeNull();
  // She refines, then sends.
  await fireEvent.changeText(screen.getByTestId('shop-field'), 'Black leggings');
  await fireEvent.press(screen.getByTestId('shop-send'));
  expect(await screen.findByText('Flare leggings')).toBeTruthy();
  expect(calls.find((c) => c.path.endsWith('/shop/search'))?.url).toContain('q=Black+leggings');
  expect(screen.queryByText(wardrobe.shop.note)).toBeNull();
});

// Decision 2: a tick files the piece to her wishlist at the tick and picks that wish; a swap takes
// one thing; the look receives a wish, never a raw Shop piece.
test('a tick on a Shop result files the wish, a swap keeps one tick, and the look receives the wish', async () => {
  const calls = mockFetch(shopRoutes());
  await shopThis();
  await fireEvent.press(await screen.findByTestId('shop-send'));
  await screen.findByText('Flare leggings');
  expect(screen.getByTestId('picker-confirm').props.accessibilityState.disabled).toBe(true);

  await fireEvent.press(screen.getByTestId('shop-pick-p1'));
  await waitFor(() => expect(ticked('p1')).toBe(true));
  expect(screen.getByTestId('shop-pick-p1').props.accessibilityLabel).toBe(
    wardrobe.shop.picked('Flare leggings'),
  );
  // Filed at the tick: the heart is full, and it is said.
  expect(await screen.findByText(wardrobe.shop.wished)).toBeTruthy();
  expect(screen.getByTestId('shop-heart-p1').props.accessibilityState.selected).toBe(true);
  expect(calls.filter((c) => c.method === 'POST' && c.path.endsWith('/shop/wishes'))).toHaveLength(
    1,
  );

  // A swap is single-select: the second tick takes the first one's place; the first stays saved.
  await fireEvent.press(screen.getByTestId('shop-pick-p2'));
  await waitFor(() => expect(ticked('p2')).toBe(true));
  expect(ticked('p1')).toBe(false);
  expect(screen.getByTestId('shop-heart-p1').props.accessibilityState.selected).toBe(true);
  // Unticking unpicks only; ticking again files nothing twice.
  await fireEvent.press(screen.getByTestId('shop-pick-p1'));
  await waitFor(() => expect(ticked('p1')).toBe(true));
  expect(calls.filter((c) => c.method === 'POST' && c.path.endsWith('/shop/wishes'))).toHaveLength(
    2,
  );

  await fireEvent.press(screen.getByRole('button', { name: lookbook.draftLook.picker.swapCta }));
  await waitFor(() =>
    expect(lastProposals(calls)?.some((p) => p.wishlistItemId === SHOP_WISH)).toBe(true),
  );
  expect(lastProposals(calls)?.some((p) => p.name === 'Leggings')).toBe(false);
});

test('the heart of a ticked Shop piece taken off also unticks it', async () => {
  const calls = mockFetch(shopRoutes());
  await shopThis();
  await fireEvent.press(await screen.findByTestId('shop-send'));
  await screen.findByText('Flare leggings');
  await fireEvent.press(screen.getByTestId('shop-pick-p1'));
  expect(await screen.findByText(wardrobe.shop.wished)).toBeTruthy();
  await waitFor(() => expect(ticked('p1')).toBe(true));
  await fireEvent.press(screen.getByTestId('shop-heart-p1'));
  await waitFor(() => expect(ticked('p1')).toBe(false));
  expect(await screen.findByText(wardrobe.shop.unwished)).toBeTruthy();
  expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  expect(screen.getByTestId('picker-confirm').props.accessibilityState.disabled).toBe(true);
  // The heart alone saves without picking.
  await fireEvent.press(screen.getByTestId('shop-heart-p2'));
  await waitFor(() =>
    expect(screen.getByTestId('shop-heart-p2').props.accessibilityState.selected).toBe(true),
  );
  expect(ticked('p2')).toBe(false);
});

const WISH = '88888888-8888-4888-8888-888888888888';
const wishOf = (over: object = {}) => ({
  id: WISH,
  label: 'Black leather biker jacket',
  category: 'Outerwear',
  categoryL2: null,
  categoryL3: null,
  color: 'black',
  brand: 'Totême',
  note: null,
  price: 1200,
  currency: 'EUR',
  size: null,
  sourceUrl: null,
  sourceLabel: null,
  image: null,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
  ...over,
});
const lastProposals = (calls: ReturnType<typeof mockFetch>) =>
  (
    calls.filter((c) => c.method === 'PATCH').at(-1)?.body as
      | { proposals?: Array<{ name: string; wishlistItemId: string | null }> }
      | undefined
  )?.proposals;

// 03b–03c (Edit look redesign, 1 Dec): Add to wishlist runs Review piece on the found piece,
// which files the wish and hands it back; the look files the row as that wish, behind Undo.
test('Add to wishlist opens Review piece on the found piece; the wish it hands back takes the row', async () => {
  const calls = mockFetch({
    ...draftRoutes(),
    [`DELETE /wishlist/items/${WISH}`]: { id: WISH, deleted: true },
  });
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  await screen.findByTestId('capture-rack-rack');
  const found = calls.find(
    (c) => c.method === 'PATCH' && (c.body as { proposals?: unknown[] }).proposals?.length === 3,
  )?.body as { proposals: Array<{ key: string; name: string }> };
  const leggings = found.proposals.find((p) => p.name === 'Leggings')?.key as string;
  await openSheet('Leggings');
  await fireEvent.press(screen.getByTestId('found-wishlist'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/wardrobe/review',
    params: {
      to: 'wishlist',
      found: JSON.stringify({ readId: JOB_ID, index: 1, key: leggings, lookId: LOOK_ID }),
    },
  });
  // Back from Review piece with the wish: the row is the wish, and Undo lets it go.
  handFoundWish(leggings, wishOf({ label: 'Leggings' }) as never);
  await fireEvent.press(screen.getByRole('tab', { name: lookbook.savedLook.tabs.details }));
  await fireEvent.press(screen.getByRole('tab', { name: lookbook.savedLook.tabs.pieces }));
  await waitFor(() => expect(lastProposals(calls)?.[1]?.wishlistItemId).toBe(WISH));
  expect(await screen.findByText(copy.sheet.wished)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: ui.undo }));
  await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
});

test('a read that fails says so with Retry, and the photo is kept', async () => {
  mockFetch({
    ...draftRoutes(),
    [`POST /looks/${LOOK_ID}/pieces/find`]: errorReply(500, 'internal'),
  });
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  expect(await screen.findByText(copy.failed)).toBeTruthy();
  expect(screen.getByRole('button', { name: copy.retry })).toBeTruthy();
  expect(screen.getByText(copy.card.later)).toBeTruthy();
});

// Tester trial 25 Nov (B2): the found rows showed no pictures, because their crops render after
// the read and nothing asked for them again until she removed a piece.
const cropUrl = (i: number) => `http://m.test/crop-${i}.webp`;
const cropImage = (i: number, status: 'pending' | 'ready') => ({
  assetId: crop(i),
  status,
  width: status === 'ready' ? 400 : null,
  height: status === 'ready' ? 500 : null,
  blurhash: null,
  renditions: status === 'ready' ? [{ width: 320, avif: cropUrl(i), webp: cropUrl(i) }] : [],
});
const drawn = (url: string) => JSON.stringify(screen.toJSON()).includes(url);

test("a draft's found rows wait on their crops and show them once they render", async () => {
  const routes = draftRoutes();
  const patch = routes[`PATCH /looks/${LOOK_ID}`];
  let rendered = false;
  const withCrops = (l: ReturnType<typeof captured>) =>
    captured({
      ...l,
      captureImages: Object.fromEntries(
        (l.proposals ?? []).flatMap((p) =>
          p.capture
            ? [[p.key, cropImage(p.capture.index, rendered ? 'ready' : 'pending')] as const]
            : [],
        ),
      ),
    });
  const calls = mockFetch({
    ...routes,
    // The write lands before the crops render; the next read of the look has them.
    [`PATCH /looks/${LOOK_ID}`]: (init: RequestInit) => withCrops(patch(init)),
    [`GET /looks/${LOOK_ID}`]: () => {
      const out = withCrops(routes[`GET /looks/${LOOK_ID}`]());
      if (out.proposals.length) rendered = true;
      return out;
    },
  });
  await renderWithApi(
    <DraftLook id={LOOK_ID} day={DAY} presentation="sheet" onClose={jest.fn()} />,
  );
  await fireEvent.press(await screen.findByTestId('capture-find'));
  expect(await screen.findByTestId('capture-rack-rack')).toBeTruthy();
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(drawn(cropUrl(0))).toBe(false);
  await waitFor(() => expect(drawn(cropUrl(0))).toBe(true), { timeout: 8000 });
  expect(drawn(cropUrl(1))).toBe(true);
  // The look itself carried them: no separate read of the crops for a draft.
  expect(calls.some((c) => c.path.endsWith('/crops'))).toBe(false);
}, 15_000);

test("a saved look's found rows show their crops before Update look", async () => {
  let rendered = false;
  const saved = captured({ status: 'saved', photo: PHOTO, image: PHOTO });
  const calls = mockFetch({
    ...draftRoutes(saved),
    [`GET /wardrobe/photo-reads/${JOB_ID}/crops`]: () => {
      const out = {
        crops: READ.map((p) => ({
          index: p.index,
          image: cropImage(p.index, rendered ? 'ready' : 'pending'),
        })),
      };
      rendered = true;
      return out;
    },
  });
  await renderWithApi(<DraftLook id={LOOK_ID} presentation="saved" onClose={jest.fn()} />);
  await fireEvent.press(await screen.findByTestId('capture-find'));
  expect(await screen.findByText('Cropped sweatshirt')).toBeTruthy();
  await waitFor(() => expect(drawn(cropUrl(0))).toBe(true), { timeout: 8000 });
  expect(drawn(cropUrl(2))).toBe(true);
  // The found rows are written at once (D1), and their crops show from the read before the look
  // comes back holding them.
  expect(
    (calls.find((c) => c.method === 'PATCH')?.body as { proposals?: unknown[] } | undefined)
      ?.proposals,
  ).toHaveLength(3);
}, 15_000);
