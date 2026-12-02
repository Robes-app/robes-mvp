import { describe, expect, it } from 'vitest';
import { buildFrameRenderPrompt as v11Frame, buildRenderPrompt as v11Render } from './v11';
import { buildFrameRenderPrompt, buildRenderPrompt, HEMS, VERSION } from './v12';

// Her look, 1 Dec: full-length trousers drawn cropped above new ankle boots.
const trousers = { name: 'Grey pleated wide-leg trousers', category: 'Bottoms', hasImage: true };
const jacket = { name: 'Beige zip-up cropped jacket', category: 'Outerwear', hasImage: true };
const boots = { name: 'Black pointed-toe ankle boots', category: 'Shoes', hasImage: true };
const look = [trousers, jacket, boots];
const twin = { face: true, figure: 'a slim frame.' };
const anchor = { face: true, figure: '' };

describe('avatar v12 (hems, 1 Dec)', () => {
  it('says trousers keep their own length over shoes, straight after NOTHING UNLISTED', () => {
    expect(VERSION).toBe(12);
    for (const p of [
      buildRenderPrompt('woman', look, twin),
      buildFrameRenderPrompt('woman', look, null, anchor),
    ]) {
      const lines = p.split('\n');
      const at = lines.indexOf(HEMS);
      expect(at).toBeGreaterThan(0);
      expect(lines[at - 1]?.startsWith('NOTHING UNLISTED')).toBe(true);
    }
  });

  it('is v11 with only the HEMS line added', () => {
    expect(buildRenderPrompt('woman', look, twin, 'outdoors').replace(`\n${HEMS}`, '')).toBe(
      v11Render('woman', look, twin, 'outdoors'),
    );
    expect(buildFrameRenderPrompt('woman', look, null, anchor).replace(`\n${HEMS}`, '')).toBe(
      v11Frame('woman', look, null, anchor),
    );
  });

  it('says nothing without trousers, without shoes, or when her note sets the hem', () => {
    const skirt = { name: 'Black midi skirt', category: 'Bottoms', hasImage: true };
    expect(buildRenderPrompt('woman', [skirt, jacket, boots], twin)).not.toContain(HEMS);
    expect(buildRenderPrompt('woman', [trousers, jacket], twin)).not.toContain(HEMS);
    const tucked = { ...trousers, styled: 'tucked into the boots' };
    expect(buildRenderPrompt('woman', [tucked, jacket, boots], twin)).not.toContain(HEMS);
    const untucked = { ...trousers, styled: 'untucked, over the boots' };
    expect(buildRenderPrompt('woman', [untucked, jacket, boots], twin)).toContain(HEMS);
  });
});
