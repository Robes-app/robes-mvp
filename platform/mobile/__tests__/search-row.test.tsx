import { render, screen } from '@testing-library/react-native';
import { SearchRow } from '@/features/wardrobe/WardrobeHeader';

// At large text sizes the field outgrew its fixed 40pt pill and its words sat low (Annie, 9 Dec):
// the pill and field now take a minimum height and grow, and the text is capped as a control's.
test('the search pill grows with large text instead of pushing its words down', async () => {
  await render(<SearchRow placeholder="Search your wishlist" value="" onChange={() => {}} />);
  const field = screen.getByLabelText('Search your wishlist');
  expect(field.props.maxFontSizeMultiplier).toBe(1.5);
  expect(field.props.className).toContain('min-h-10');
  expect(field.props.className).not.toMatch(/(^|\s)h-full(\s|$)/);
  expect(field.props.style).not.toHaveProperty('height');
});
