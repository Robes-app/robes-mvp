import { wardrobeBox as copy } from '@robes/copy';
import { wardrobeBox } from '@robes/core/wardrobe-box';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { BoxCard } from './wardrobe-box';

const noop = () => {};
const card = (pieces: number, liberty: 'styling' | 'ready' = 'styling', preview = false) => {
  const view = wardrobeBox(pieces, liberty, 0);
  if (!view) throw new Error('no box');
  return renderToStaticMarkup(
    <BoxCard view={view} preview={preview} onPreview={noop} onOpenLooks={noop} />,
  );
};

// The wardrobe box PRD (14 Dec 2026). Native twin: mobile/__tests__/wardrobe-box.test.tsx.
// On the Wardrobe since 16 Dec 2026, under the header's +, so the box carries none.
test('the box: eyebrow, counter, line and four stages, no +', () => {
  const html = card(2);
  expect(html).toContain(copy.eyebrow);
  expect(html).toContain(copy.counterSpoken(2, 5));
  expect(html).toContain('Three more pieces. <em');
  expect(html).toContain('Build your first look.');
  for (const s of ['Look', 'Capsule', 'Occasions', 'Stylist']) expect(html).toContain(`>${s}<`);
  expect(html).toContain('data-testid="wardrobe-box-stylist"');
  expect(html).not.toContain('wardrobe-box-add');
  expect(html.match(/<button/g)).toHaveLength(1);
});

test('the Stylist preview: the reward line, at 50, and × to go back', () => {
  const html = card(6, 'styling', true);
  expect(html).toContain(copy.preview);
  expect(html).toContain(copy.previewCounter);
  expect(html).toContain('aria-pressed="true"');
  expect(html).toContain('data-testid="wardrobe-box-close"');
});

test('at fifty: styling has nothing to tap; ready has the arrow', () => {
  const styling = card(55);
  expect(styling).toContain(copy.styling);
  expect(styling).not.toContain('<button');
  const ready = card(50, 'ready');
  expect(ready).toContain(copy.ready);
  expect(ready).toContain('data-testid="wardrobe-box-looks"');
});

// Tester, 15 Dec 2026: "Create a capsule war…" was cut off on the Wardrobe. The line wraps instead.
test('the line is never cut off', () => {
  for (const html of [card(10), card(20)]) {
    expect(html).toContain('<em class="text-ink-muted">');
    expect(html).not.toMatch(/truncate|line-clamp|text-ellipsis/);
  }
});
