import { wardrobe } from '@robes/copy';
import { readDraft } from '@robes/core/add-flow';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { RecordRows, type RecordValues } from './piece-rows';

const draft = readDraft({
  label: 'Navy satin midi skirt',
  brand: null,
  notes: null,
  categoryL2: 'Skirts',
  categoryL3: null,
  color: null,
});
const skirt: RecordValues = { ...draft, category: 'Bottoms', detail: null, length: null };
const html = (values: RecordValues, wish = false) =>
  renderToStaticMarkup(<RecordRows values={values} onField={() => {}} only="piece" wish={wish} />);
const lengthRow = (markup: string) => markup.includes(`>${wardrobe.piece.rows.length}<`);
// The Length row's own button, from its label to its end.
const lengthButton = (markup: string) => {
  const at = markup.indexOf(`>${wardrobe.piece.rows.length}<`);
  return markup.slice(at, markup.indexOf('</button>', at));
};

// Plan 2026-12-08-piece-length: the Length row follows Detail on an owned piece whose kind has
// lengths. Native twin: mobile/__tests__/piece-rows.test.tsx.
test('a skirt shows its Length row: its label once set, Add while it is not', () => {
  const set = html({ ...skirt, length: 'ankle' });
  expect(lengthRow(set)).toBe(true);
  expect(lengthButton(set)).toContain(`>${wardrobe.length.choices.ankle}<`);
  expect(set.indexOf(wardrobe.piece.rows.detail)).toBeLessThan(
    set.indexOf(wardrobe.piece.rows.length),
  );
  expect(lengthButton(html({ ...skirt, createdAt: '2026-12-10T09:00:00.000Z' }))).toContain(
    `>${wardrobe.piece.add}<`,
  );
});

test('shoes, a wish and a record with no length to show (Review) have no Length row', () => {
  expect(
    lengthRow(
      html({ ...skirt, label: 'Black ballet flats', category: 'Shoes', categoryL2: 'Flats' }),
    ),
  ).toBe(false);
  expect(lengthRow(html({ ...skirt, length: 'midi' }, true))).toBe(false);
  const { length: _, ...review } = skirt;
  expect(lengthRow(html(review))).toBe(false);
});

// Annie, 10 Dec 2026: a length an older read guessed from a hanger photo is asked about.
test('an older name’s length asks "Is this midi?" with Check, until she sets one', () => {
  const old = { ...skirt, createdAt: '2026-12-07T16:11:40.000Z' };
  const asked = lengthButton(html(old));
  expect(asked).toContain(`>${wardrobe.length.ask('midi')}<`);
  expect(asked).toContain(`>${wardrobe.piece.check}<`);
  expect(asked).toContain(wardrobe.length.check);
  const set = lengthButton(html({ ...old, length: 'ankle' }));
  expect(set).toContain(`>${wardrobe.length.choices.ankle}<`);
  expect(set).not.toContain(wardrobe.length.check);
});
