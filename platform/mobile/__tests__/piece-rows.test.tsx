import { wardrobe } from '@robes/copy';
import { readDraft } from '@robes/core/add-flow';
import { render, screen } from '@testing-library/react-native';
import { RecordRows } from '../src/features/wardrobe/PieceRows';

const base = readDraft({
  label: 'Crew neck jumper',
  brand: 'Acne',
  notes: null,
  categoryL2: null,
  categoryL3: null,
  color: null,
});

// The canvas's COLOUR tab (3b, PRD §7.3): the main colour and the print carry a small round swatch
// ahead of the name; the additional colours read as words.
test('the main colour and the print show their swatch; the additional colours are words', async () => {
  await render(
    <RecordRows
      values={{ ...base, colourShade: 'navy', colourExtra: ['acid', 'saffron'], print: 'stripes' }}
      onField={() => {}}
    />,
  );
  expect(screen.getByText('Acid · Saffron')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.print}: Stripes` }),
  ).toBeTruthy();
  expect(screen.getByTestId('shade-swatch-navy')).toBeTruthy();
  expect(screen.getByTestId('print-swatch-stripes')).toBeTruthy();
  expect(screen.queryByTestId('shade-swatch-acid')).toBeNull();
});

test('an empty colour row reads Add', async () => {
  await render(
    <RecordRows values={{ ...base, colourExtra: [], print: null }} onField={() => {}} />,
  );
  expect(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.print}: ${wardrobe.piece.add}` }),
  ).toBeTruthy();
  expect(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.extra}: ${wardrobe.piece.add}` }),
  ).toBeTruthy();
});

test('while Robes reads, no swatch shows ahead of the words', async () => {
  await render(
    <RecordRows
      values={{ ...base, colourShade: 'navy', colourExtra: ['acid'], print: 'stripes' }}
      onField={() => {}}
      reading
    />,
  );
  expect(screen.queryByTestId('shade-swatch-navy')).toBeNull();
  expect(screen.queryByTestId('print-swatch-stripes')).toBeNull();
});

// Cutout brief §8: a piece's one defining detail is a row on its PIECE tab, hers to change.
// Web twin: the Detail row in app/src/components/wardrobe/piece-rows.tsx.
test('an owned piece shows its defining detail, and Add when there is none', async () => {
  const { rerender } = await render(
    <RecordRows
      values={{ ...base, detail: 'Strong padded shoulder' }}
      onField={() => {}}
      only="piece"
    />,
  );
  expect(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.detail}: Strong padded shoulder` }),
  ).toBeTruthy();
  await rerender(<RecordRows values={{ ...base, detail: null }} onField={() => {}} only="piece" />);
  expect(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.detail}: ${wardrobe.piece.add}` }),
  ).toBeTruthy();
});

test('a record with no detail to show (Review, a wish) has no Detail row', async () => {
  const { rerender } = await render(<RecordRows values={base} onField={() => {}} only="piece" />);
  expect(screen.queryByText(wardrobe.piece.rows.detail)).toBeNull();
  await rerender(
    <RecordRows values={{ ...base, detail: 'Bold lapel' }} onField={() => {}} only="piece" wish />,
  );
  expect(screen.queryByText(wardrobe.piece.rows.detail)).toBeNull();
});

// Plan 2026-12-08-piece-length: Length follows Detail on an owned piece whose kind has lengths.
// Web twin: app/src/components/wardrobe/piece-rows.test.tsx.
const skirt = { ...base, label: 'Navy satin midi skirt', categoryL2: 'Skirts', detail: null };

test('a skirt shows its Length row: its label once set, Add while it is not', async () => {
  const { rerender } = await render(
    <RecordRows values={{ ...skirt, length: 'ankle' }} onField={() => {}} only="piece" />,
  );
  expect(
    screen.getByRole('button', {
      name: `${wardrobe.piece.rows.length}: ${wardrobe.length.choices.ankle}`,
    }),
  ).toBeTruthy();
  await rerender(
    <RecordRows
      values={{ ...skirt, length: null, createdAt: '2026-12-10T09:00:00.000Z' }}
      onField={() => {}}
      only="piece"
    />,
  );
  expect(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.length}: ${wardrobe.piece.add}` }),
  ).toBeTruthy();
});

test('shoes, a wish and a record with no length to show (Review) have no Length row', async () => {
  const { rerender } = await render(
    <RecordRows
      values={{ ...skirt, label: 'Black ballet flats', categoryL2: 'Flats', length: null }}
      onField={() => {}}
      only="piece"
    />,
  );
  expect(screen.queryByText(wardrobe.piece.rows.length)).toBeNull();
  await rerender(
    <RecordRows values={{ ...skirt, length: 'midi' }} onField={() => {}} only="piece" wish />,
  );
  expect(screen.queryByText(wardrobe.piece.rows.length)).toBeNull();
  await rerender(<RecordRows values={skirt} onField={() => {}} only="piece" />);
  expect(screen.queryByText(wardrobe.piece.rows.length)).toBeNull();
});

// Annie, 10 Dec 2026: a length an older read guessed from a hanger photo is asked about.
test('an older name’s length asks "Is this midi?" with Check, until she sets one', async () => {
  const old = { ...skirt, length: null, createdAt: '2026-12-07T16:11:40.000Z' };
  const { rerender } = await render(<RecordRows values={old} onField={() => {}} only="piece" />);
  expect(
    screen.getByRole('button', {
      name: `${wardrobe.piece.rows.length}: ${wardrobe.length.ask('midi')}. ${wardrobe.length.check}`,
    }),
  ).toBeTruthy();
  expect(screen.getByText(wardrobe.piece.check)).toBeTruthy();
  await rerender(
    <RecordRows values={{ ...old, length: 'ankle' }} onField={() => {}} only="piece" />,
  );
  expect(
    screen.getByRole('button', {
      name: `${wardrobe.piece.rows.length}: ${wardrobe.length.choices.ankle}`,
    }),
  ).toBeTruthy();
});
