import { wardrobe } from '@robes/copy';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert, Linking, View } from 'react-native';
import { ShotCamera } from '../src/features/capture/ShotCamera';
import { Camera } from '../src/features/wardrobe/Camera';
import { CAPTURE_MAX, captureSize, downscale } from '../src/features/wardrobe/camera-capture';
import { nativeAnalytics } from '../src/lib/analytics';
import { errorReply, mockFetch, renderWithApi } from './support/api';
import { ASSET_ID, JOB_ID } from './support/fixtures';
import { mockParams, mockRouter } from './support/router';

jest.mock('expo-router', () => jest.requireActual('./support/router').mockRouterModule);
jest.mock('../src/lib/auth-client', () => ({ authClient: { getCookie: () => null } }));
jest.mock('expo-image-picker', () => ({
  getCameraPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

const mockTakePicture = jest.fn(async () => ({
  uri: 'file:///tmp/shot.jpg',
  width: 3024,
  height: 4032,
  format: 'jpg' as const,
}));
let mockGranted = true;
let mockCanAsk = true;
jest.mock('expo-camera', () => {
  const { useEffect } = require('react');
  const request = jest.fn(async () => ({ granted: mockGranted }));
  return {
    useCameraPermissions: () => [{ granted: mockGranted, canAskAgain: mockCanAsk }, request],
    // The preview renders nothing here; it hands back the shutter's ref and reports itself ready.
    CameraView: ({
      ref,
      onCameraReady,
    }: {
      ref?: { current: unknown };
      onCameraReady?: () => void;
    }) => {
      useEffect(() => {
        if (ref) ref.current = { takePictureAsync: mockTakePicture };
        onCameraReady?.();
      });
      return null;
    },
  };
});

// Call sites report through the consent-gated client (observability.test.ts proves the gate).
const track = jest.spyOn(nativeAnalytics, 'track');

const mockResize = jest.fn();
const mockSave = jest.fn(async () => ({ uri: 'file:///tmp/small.jpg', width: 1200, height: 1600 }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => {
      const context = { resize: mockResize, renderAsync: async () => ({ saveAsync: mockSave }) };
      mockResize.mockReturnValue(context);
      return context;
    },
  },
}));

const copy = wardrobe.capture.camera;
const old = wardrobe.camera;

beforeEach(() => {
  mockGranted = true;
  mockCanAsk = true;
  jest.clearAllMocks();
  for (const k of Object.keys(mockParams)) delete mockParams[k];
  mockTakePicture.mockResolvedValue({
    uri: 'file:///tmp/shot.jpg',
    width: 3024,
    height: 4032,
    format: 'jpg',
  });
  mockSave.mockResolvedValue({ uri: 'file:///tmp/small.jpg', width: 1200, height: 1600 });
});

const UPLOAD = {
  'POST /uploads': {
    assetId: ASSET_ID,
    upload: {
      method: 'PUT',
      url: 'http://minio.test/robes/uploads/x/original?sig=1',
      headers: { 'content-type': 'image/jpeg' },
      expiresAt: '2026-09-24T11:00:00.000Z',
    },
  },
  'PUT /robes/uploads/x/original': {},
  [`POST /uploads/${ASSET_ID}/complete`]: {
    id: ASSET_ID,
    kind: 'wardrobe',
    status: 'pending',
    width: null,
    height: null,
    blurhash: null,
    master: null,
    renditions: [],
  },
  'POST /wardrobe/photo-reads': { jobId: JOB_ID, status: 'queued' },
  [`GET /jobs/${JOB_ID}`]: {
    id: JOB_ID,
    kind: 'wardrobe_pieces',
    status: 'succeeded',
    stage: 'text',
    output: { assetId: ASSET_ID, noItemDetected: false, readPieces: [readPiece(0), readPiece(1)] },
    error: null,
    cancelRequested: false,
    createdAt: '2026-10-15T10:00:00.000Z',
    updatedAt: '2026-10-15T10:00:00.000Z',
    finishedAt: '2026-10-15T10:00:01.000Z',
  },
};

function readPiece(index: number) {
  return {
    index,
    label: index ? 'Black leggings' : 'Cream tee',
    category: index ? 'Bottoms' : 'Tops',
    categoryL2: null,
    categoryL3: null,
    color: null,
    brand: null,
    notes: null,
    box: { x: 0, y: 0, w: 1, h: 1 },
    match: null,
    cropAssetId: ASSET_ID,
  };
}

const show = () => renderWithApi(<Camera />);

const shutter = () => screen.getByRole('button', { name: copy.shutter });

test('a shot is capped on its longest side, and a small frame is left alone', () => {
  expect(CAPTURE_MAX).toBe(1600);
  expect(captureSize(3024, 4032)).toEqual({ width: 1200, height: 1600 });
  expect(captureSize(4032, 3024)).toEqual({ width: 1600, height: 1200 });
  // Never upscaled, and never a fractional size.
  expect(captureSize(800, 1000)).toEqual({ width: 800, height: 1000 });
  expect(captureSize(1601, 1067)).toEqual({ width: 1600, height: 1066 });
  expect(captureSize(0, 0)).toEqual({ width: 0, height: 0 });
});

test('downscale resizes an oversized frame to JPEG and leaves one within the cap', async () => {
  const big = await downscale({ uri: 'file:///tmp/shot.jpg', width: 3024, height: 4032 });
  expect(mockResize).toHaveBeenCalledWith({ width: 1200, height: 1600 });
  expect(mockSave).toHaveBeenCalledWith({ format: 'jpeg', compress: 0.9 });
  expect(big).toEqual({
    uri: 'file:///tmp/small.jpg',
    mimeType: 'image/jpeg',
    width: 1200,
    height: 1600,
  });

  mockResize.mockClear();
  const small = await downscale({ uri: 'file:///tmp/shot.jpg', width: 900, height: 1200 });
  expect(mockResize).not.toHaveBeenCalled();
  expect(small).toEqual({
    uri: 'file:///tmp/shot.jpg',
    mimeType: 'image/jpeg',
    width: 900,
    height: 1200,
  });
});

test('shots accumulate in one sitting: the counter, the strip and REVIEW n follow', async () => {
  const calls = mockFetch(UPLOAD);
  await show();
  // Before the first shot: the hint, no counter, no Review.
  expect(screen.getByText(copy.hint)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Review/ })).toBeNull();

  await act(async () => {
    await fireEvent.press(shutter());
  });
  await waitFor(() => expect(screen.getByText(copy.ready(1))).toBeTruthy());
  expect(screen.getByText(copy.next)).toBeTruthy();
  expect(screen.getAllByTestId('piece-camera-thumb')).toHaveLength(1);
  await act(async () => {
    await fireEvent.press(shutter());
  });
  await waitFor(() => expect(screen.getByText(copy.ready(2))).toBeTruthy());
  expect(screen.getAllByTestId('piece-camera-thumb')).toHaveLength(2);
  await waitFor(() => expect(calls.filter((c) => c.path.endsWith('/photo-reads'))).toHaveLength(2));
  // Nothing files from the camera.
  expect(calls.some((c) => c.path.includes('/file') || c.path.endsWith('/batch'))).toBe(false);

  const review = screen.getByRole('button', { name: copy.review(2) });
  await waitFor(() => expect(review.props.accessibilityState.disabled).toBe(false));
  await fireEvent.press(review);
  // Review opens over the camera (a push), so coming back keeps the sitting.
  const href = mockRouter.push.mock.calls.at(-1)?.[0] as {
    pathname: string;
    params: { to: string; from: string; shots: string };
  };
  expect(href.pathname).toBe('/wardrobe/review');
  expect(href.params).toMatchObject({ to: 'wardrobe', from: 'camera' });
  expect(JSON.parse(href.params.shots)).toEqual([
    { uri: 'file:///tmp/small.jpg', width: 1200, height: 1600, jobId: JOB_ID },
    { uri: 'file:///tmp/small.jpg', width: 1200, height: 1600, jobId: JOB_ID },
  ]);
  expect(track.mock.calls).toEqual([['camera_opened'], ['camera_filed', { n: 2 }]]);
});

// Testers, 2 Dec: four ticks and "4 pieces ready" over a dimmed Review 4 that would not open —
// the photos were still uploading, one at a time, and nothing said so.
test('a shot still uploading shows a spinner and says so; Review opens once it lands', async () => {
  mockFetch(UPLOAD);
  // The read's start waits until the test lets it through: the photo is still on its way.
  const real = globalThis.fetch;
  let release = () => {};
  const held = new Promise<void>((r) => {
    release = r;
  });
  globalThis.fetch = jest.fn(async (input: unknown, init?: RequestInit) => {
    if (String(input).endsWith('/wardrobe/photo-reads')) await held;
    return real(input as RequestInfo, init);
  }) as unknown as typeof fetch;
  await show();
  await act(async () => {
    await fireEvent.press(shutter());
  });
  await waitFor(() => expect(screen.getByText(copy.uploaded(0, 1))).toBeTruthy());
  expect(screen.getByTestId('piece-camera-thumb-pending')).toBeTruthy();
  expect(screen.queryByText(copy.ready(1))).toBeNull();
  const review = screen.getByRole('button', { name: copy.review(1) });
  expect(review.props.accessibilityState.disabled).toBe(true);

  await act(async () => release());
  await waitFor(() => expect(screen.getByText(copy.ready(1))).toBeTruthy());
  expect(screen.queryByTestId('piece-camera-thumb-pending')).toBeNull();
  expect(screen.getByText(copy.next)).toBeTruthy();
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: copy.review(1) }).props.accessibilityState.disabled,
    ).toBe(false),
  );
});

test('a shot that could not upload says so on its tile, and Review leaves it out', async () => {
  mockFetch({ ...UPLOAD, 'POST /wardrobe/photo-reads': errorReply(500, 'internal') });
  await show();
  await act(async () => {
    await fireEvent.press(shutter());
  });
  await waitFor(() => expect(screen.getByTestId('piece-camera-thumb-failed')).toBeTruthy());
  expect(screen.getByRole('button', { name: copy.review(0) })).toBeTruthy();
  expect(screen.queryByText(copy.ready(1))).toBeNull();
});

test('several of her photos join the sitting at once', async () => {
  const picker = jest.requireMock('expo-image-picker') as {
    launchImageLibraryAsync: jest.Mock;
  };
  picker.launchImageLibraryAsync.mockResolvedValueOnce({
    canceled: false,
    assets: [
      { uri: 'file:///tmp/a.jpg', width: 800, height: 1000 },
      { uri: 'file:///tmp/b.jpg', width: 800, height: 1000 },
      { uri: 'file:///tmp/c.jpg', width: 800, height: 1000 },
    ],
  });
  mockFetch(UPLOAD);
  await show();
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: copy.photos }));
  });
  await waitFor(() => expect(screen.getByText(copy.ready(3))).toBeTruthy());
  expect(screen.getByRole('button', { name: copy.review(3) })).toBeTruthy();
});

// 25 Nov: ten chosen photos took seconds to arrive with nothing on screen; she closed the camera,
// chose them again, and the first ten landed too, doubling the sitting.
test('chosen photos show a waiting tile at once, and a pick that lands after the camera closed adds nothing', async () => {
  const picker = jest.requireMock('expo-image-picker') as {
    launchImageLibraryAsync: jest.Mock;
  };
  let answer: (value: unknown) => void = () => {};
  picker.launchImageLibraryAsync.mockReturnValueOnce(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  const onAdd = jest.fn();
  const view = await renderWithApi(
    <ShotCamera
      copy={{
        title: old.title,
        close: copy.close,
        shutter: copy.shutter,
        photos: copy.photos,
        adding: copy.adding,
        hint: copy.hint,
        next: copy.next,
        full: copy.full,
        denied: copy.denied,
        allow: old.allow,
        failed: wardrobe.addFailed,
        ready: copy.ready,
        done: copy.review,
        taken: old.taken,
      }}
      shots={[]}
      max={12}
      canDone={false}
      onAdd={onAdd}
      onDone={jest.fn()}
      onClose={jest.fn()}
    />,
  );
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: copy.photos }));
  });
  expect(screen.getByTestId('piece-camera-adding')).toBeTruthy();
  expect(screen.getByText(copy.adding)).toBeTruthy();
  // A second tap while they are on their way opens nothing more.
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: copy.photos }));
  });
  expect(picker.launchImageLibraryAsync).toHaveBeenCalledTimes(1);

  // The camera closes (its place taken by nothing) before the pick answers.
  await view.rerender(<View />);
  await act(async () => {
    answer({ canceled: false, assets: [{ uri: 'file:///tmp/a.jpg', width: 800, height: 1000 }] });
  });
  expect(onAdd).not.toHaveBeenCalled();
});

test('where the pieces go comes from the Add pieces sheet; the camera has no toggle', async () => {
  mockParams.to = 'wishlist';
  mockFetch(UPLOAD);
  await show();
  expect(screen.queryByRole('radiogroup')).toBeNull();
  expect(screen.queryByRole('radio')).toBeNull();
  await act(async () => {
    await fireEvent.press(shutter());
  });
  const review = await screen.findByRole('button', { name: copy.review(1) });
  await waitFor(() => expect(review.props.accessibilityState.disabled).toBe(false));
  await fireEvent.press(review);
  const href = mockRouter.push.mock.calls.at(-1)?.[0] as { params: { to: string } };
  expect(href.params.to).toBe('wishlist');
});

test('closing with shots held asks first; with none it just leaves', async () => {
  const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockFetch(UPLOAD);
  await show();
  const close = () => screen.getByRole('button', { name: copy.close });

  await fireEvent.press(close());
  expect(ask).not.toHaveBeenCalled();
  expect(mockRouter.back).toHaveBeenCalled();

  mockRouter.back.mockClear();
  await act(async () => {
    await fireEvent.press(shutter());
  });
  await fireEvent.press(close());
  expect(ask).toHaveBeenCalledWith(old.leave(1), old.leaveBody, [
    { text: old.stay, style: 'cancel' },
    { text: old.leaveConfirm, style: 'destructive', onPress: expect.any(Function) },
  ]);
  expect(mockRouter.back).not.toHaveBeenCalled();
  // Leaving them is the destructive answer.
  ask.mock.calls.at(-1)?.[2]?.[1]?.onPress?.();
  expect(mockRouter.back).toHaveBeenCalled();
  ask.mockRestore();
});

test('a refused camera says so, never a blank viewfinder, and opens Settings', async () => {
  mockGranted = false;
  mockCanAsk = false;
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  mockFetch(UPLOAD);
  await show();
  expect(screen.getByText(copy.denied)).toBeTruthy();
  expect(shutter().props.accessibilityState.disabled).toBe(true);
  // Her photos still work.
  expect(screen.getByRole('button', { name: copy.photos })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: old.allow }));
  expect(settings).toHaveBeenCalled();
  settings.mockRestore();
});
