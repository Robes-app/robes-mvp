import { describe, expect, it } from 'vitest';
import { openStyled, opensStyled, styledOpened } from './wish-style';

describe('wish style', () => {
  it('opens the style box on that wish once, and on no other', () => {
    expect(opensStyled('wish-1')).toBe(false);
    openStyled('wish-1');
    expect(opensStyled('wish-1')).toBe(true);
    expect(opensStyled('wish-1')).toBe(true);
    expect(opensStyled('wish-2')).toBe(false);
    styledOpened();
    expect(opensStyled('wish-1')).toBe(false);
  });
});
