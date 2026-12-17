import { wardrobeBox as copy } from '@robes/copy';
import { wardrobeBox } from '@robes/core/wardrobe-box';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { BoxCard, WardrobeBox } from '../src/features/wardrobe/WardrobeBox';
import { nativeAnalytics } from '../src/lib/analytics';
import { mockFetch, renderWithApi } from './support/api';
import { Providers } from './support/providers';
import { mockRouter } from './support/router';

jest.mock('expo-router', () => jest.requireActual('./support/router').mockRouterModule);
jest.mock('../src/lib/auth-client', () => ({ authClient: { getCookie: () => null } }));

const track = jest.spyOn(nativeAnalytics, 'track');
beforeEach(() => jest.clearAllMocks());

const routes = (pieces: number, liberty = 'styling') => ({
  'GET /wardrobe/box': { pieces, liberty },
});

// On the Wardrobe since 16 Dec 2026: her count is the screen's own, and the box has no +.
// Web twin: app/src/components/wardrobe/wardrobe-box.test.tsx.
test('the box counts towards the next stage and counts down', async () => {
  const calls = mockFetch(routes(2));
  await renderWithApi(<WardrobeBox pieces={2} />);
  expect(await screen.findByTestId('wardrobe-box')).toBeTruthy();
  expect(screen.getByText(copy.eyebrow)).toBeTruthy();
  expect(screen.getByTestId('wardrobe-box-counter').props.accessibilityLabel).toBe(
    copy.counterSpoken(2, 5),
  );
  expect(screen.getByText(/Three more pieces\./)).toBeTruthy();
  expect(screen.getByText('Build your first look.')).toBeTruthy();
  for (const label of ['Look', 'Capsule', 'Occasions', 'Stylist']) {
    expect(screen.getByText(label)).toBeTruthy();
  }
  expect(track).toHaveBeenCalledWith('wardrobe_box_viewed', {
    piece_count: 2,
    next_unlock: 'look',
  });
  expect(screen.queryByTestId('wardrobe-box-add')).toBeNull();
  // Liberty's looks are asked for only at fifty.
  expect(calls.some((c) => c.path.endsWith('/wardrobe/box'))).toBe(false);
});

test('a stage crossed while she is on the Wardrobe is counted once', async () => {
  mockFetch(routes(4));
  const view = await renderWithApi(<WardrobeBox pieces={4} />);
  await view.rerender(
    <Providers queryClient={view.queryClient}>
      <WardrobeBox pieces={5} />
    </Providers>,
  );
  expect(track).toHaveBeenCalledWith('unlock_reached', { stage: 'look' });
});

test('Stylist previews the reward; × or a second tap goes back', async () => {
  mockFetch(routes(6));
  await renderWithApi(<WardrobeBox pieces={6} />);
  const stylist = await screen.findByTestId('wardrobe-box-stylist');
  await fireEvent.press(stylist);
  expect(screen.getByText(copy.preview)).toBeTruthy();
  expect(screen.getByText(copy.previewCounter)).toBeTruthy();
  expect(screen.getByTestId('wardrobe-box-stylist').props.accessibilityState).toEqual({
    selected: true,
  });
  expect(track).toHaveBeenCalledWith('stylist_preview_tapped', { piece_count: 6 });
  await fireEvent.press(screen.getByTestId('wardrobe-box-close'));
  expect(screen.getByText('Add your staples.', { exact: false })).toBeTruthy();
  await fireEvent.press(screen.getByTestId('wardrobe-box-stylist'));
  await fireEvent.press(screen.getByTestId('wardrobe-box-stylist'));
  expect(screen.queryByText(copy.preview)).toBeNull();
});

test('at fifty: Liberty is styling, nothing to tap', async () => {
  mockFetch(routes(52));
  await renderWithApi(<WardrobeBox pieces={52} />);
  expect(await screen.findByText(copy.styling)).toBeTruthy();
  expect(screen.getByTestId('wardrobe-box-counter').props.accessibilityLabel).toBe(
    copy.counterSpoken(50, 50),
  );
  expect(screen.queryByTestId('wardrobe-box-add')).toBeNull();
  expect(screen.queryByTestId('wardrobe-box-stylist')).toBeNull();
});

test('looks ready: the arrow opens Suggested', async () => {
  mockFetch(routes(50, 'ready'));
  await renderWithApi(<WardrobeBox pieces={50} />);
  expect(await screen.findByText(copy.ready)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('wardrobe-box-looks'));
  expect(mockRouter.push).toHaveBeenCalledWith('/looks?tab=suggested');
  expect(track).toHaveBeenCalledWith('liberty_looks_opened');
});

test('retired once every look Liberty sent is saved or deleted', async () => {
  const calls = mockFetch(routes(60, 'done'));
  await renderWithApi(<WardrobeBox pieces={60} />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  expect(calls.some((c) => c.path.endsWith('/wardrobe/box'))).toBe(true);
  expect(screen.queryByTestId('wardrobe-box')).toBeNull();
});

// Tester, 15 Dec 2026: "Create a capsule war…" was cut off on the Wardrobe. The line wraps instead.
test('the line is never cut off', async () => {
  const view = wardrobeBox(10, 'styling', 0);
  if (!view) throw new Error('no box');
  const noop = () => {};
  await renderWithApi(<BoxCard view={view} preview={false} onPreview={noop} onOpenLooks={noop} />);
  expect(screen.getByTestId('wardrobe-box-line').props.numberOfLines).toBeUndefined();
  expect(screen.getByText('Create a capsule wardrobe.')).toBeTruthy();
});
