import { describe, expect, it } from 'vitest';
import { ROBES_LOOK_NAME_MAX, robesLookName } from './name';

describe('robesLookName', () => {
  it('keeps a name that fits, tidied', () => {
    expect(robesLookName('Graphic tee, styled')).toBe('Graphic tee, styled');
    expect(robesLookName('  Silk and   denim. ')).toBe('Silk and denim');
  });

  it('drops ", styled" first when the name runs long', () => {
    expect(robesLookName('Black velvet blazer, styled')).toBe('Black velvet blazer');
  });

  it('cuts whole words, never ending on a dangling one', () => {
    expect(robesLookName('Velvet for the evening out in town')).toBe('Velvet for the evening');
    expect(robesLookName('Oversized wool blazer with the jeans')).toBe('Oversized wool blazer');
    expect(robesLookName('Camel coat and the grey scarf')).toBe('Camel coat');
  });

  it('is never longer than the limit', () => {
    for (const raw of [
      'Black velvet blazer, styled',
      'Supercalifragilisticexpialidocious trousers',
      'A very long name Robes wrote for a look that would never fit on a tile',
    ]) {
      expect(robesLookName(raw).length).toBeLessThanOrEqual(ROBES_LOOK_NAME_MAX);
      expect(robesLookName(raw).length).toBeGreaterThan(0);
    }
    expect(robesLookName('Supercalifragilisticexpialidocious trousers')).toBe(
      'Supercalifragilisticex',
    );
  });
});
