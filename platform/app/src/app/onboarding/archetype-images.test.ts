import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { archetypeImageCount, SEED_WEARERS, styleTypesFor } from '@robes/core/style-dna';
import { describe, expect, it } from 'vitest';
import { archetypeImages } from './archetype-images';

const PUBLIC = fileURLToPath(new URL('../../../public', import.meta.url));

describe('archetype photographs', () => {
  it('bundles every photograph for each wearer’s styles: three for hers, four for his', () => {
    for (const wearer of [...SEED_WEARERS, 'unspecified'])
      for (const type of styleTypesFor(wearer)) {
        const images = archetypeImages(type, wearer);
        expect(images).toHaveLength(archetypeImageCount(wearer));
        for (const { src } of images) expect(existsSync(`${PUBLIC}${src}`), src).toBe(true);
      }
    expect(archetypeImageCount('woman')).toBe(3);
  });
});
