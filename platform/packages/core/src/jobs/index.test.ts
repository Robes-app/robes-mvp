import { describe, expect, it } from 'vitest';
import { isShopRefusal } from './index';

describe('isShopRefusal', () => {
  it('is a shop saying no, not a page Robes couldn’t read', () => {
    for (const code of ['fetch_status_401', 'fetch_status_403', 'fetch_status_429']) {
      expect(isShopRefusal(code)).toBe(true);
    }
    for (const code of [
      'fetch_status_404',
      'fetch_timeout',
      'fetch_no_product',
      'internal',
      null,
      undefined,
    ]) {
      expect(isShopRefusal(code)).toBe(false);
    }
  });
});
