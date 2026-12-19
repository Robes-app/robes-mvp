import { describe, expect, it } from 'vitest';
import { bareUnderLayers, layersLine, legsBare } from './garments';

// Eimear's look of 15 Dec 2026, every piece a pasted link still filed as "Other".
const jumper = { name: 'Magoo turtleneck sweater', category: 'Other' };
const jean = { name: 'Childhood Jean', category: 'Other' };
const jacket = { name: 'Grained leather jacket black', category: 'Other' };
const glasses = { name: 'MOLINO 55', category: 'Other' };

describe('a piece filed as "Other" is read by its name', () => {
  it('names the jacket as the outer layer over the jumper', () => {
    expect(layersLine([jean, jumper, glasses, jacket])).toContain(
      'the Magoo turtleneck sweater, then the Grained leather jacket black as the outer layer',
    );
  });

  it('reads the same as the piece with its category', () => {
    expect(layersLine([jumper, jacket])).toBe(
      layersLine([
        { ...jumper, category: 'Tops' },
        { ...jacket, category: 'Outerwear' },
      ]),
    );
  });

  it('names each piece in one layer only', () => {
    const line = layersLine([jumper, { name: 'Wool shirt jacket', category: 'Other' }]);
    expect(line.match(/Wool shirt jacket/g)).toHaveLength(1);
  });

  it('knows jeans and a nightgown cover her legs', () => {
    expect(legsBare([jumper, jean, jacket])).toBe(false);
    expect(legsBare([{ name: 'Embroidered floral nightgown', category: 'Other' }])).toBe(false);
    expect(legsBare([jumper, jacket])).toBe(true);
  });

  it('draws a jacket done up only with nothing under it', () => {
    expect(bareUnderLayers([jean, jacket])).toEqual([jacket]);
    expect(bareUnderLayers([jumper, jacket])).toEqual([]);
  });

  it('lets a real category outrank the name', () => {
    expect(legsBare([{ name: 'Jeans-blue scarf', category: 'Accessories' }])).toBe(true);
    expect(layersLine([jumper, { name: 'Jacket brooch', category: 'Accessories' }])).toBe('');
  });
});

// Liberty, 18 Dec 2026: the sweatshirt came first on the rack, so the shirt under it was drawn over.
describe('tops are layered by weight, never by the rack’s order', () => {
  const tops = (...names: string[]) => names.map((name) => ({ name, category: 'Tops' }));
  const order = (line: string, names: string[]) =>
    names
      .map((n) => line.indexOf(`the ${n}`))
      .every((at, i, all) => at >= 0 && (i === 0 || at > (all[i - 1] ?? 0)));

  it('puts a shirt under a sweatshirt, whichever comes first', () => {
    const line = layersLine(tops('Navy collared sweatshirt', 'Striped button-down shirt'));
    expect(order(line, ['Striped button-down shirt', 'Navy collared sweatshirt'])).toBe(true);
  });

  it('puts a turtleneck under a shirt, and a shirt under a knit vest or jumper', () => {
    expect(
      order(layersLine(tops('Red knit vest', 'Light blue button-up shirt')), [
        'Light blue button-up shirt',
        'Red knit vest',
      ]),
    ).toBe(true);
    expect(
      order(
        layersLine(
          tops(
            'Navy blue polo sweatshirt',
            'Blue and white striped collared shirt',
            'Red and navy striped turtleneck',
          ),
        ),
        [
          'Red and navy striped turtleneck',
          'Blue and white striped collared shirt',
          'Navy blue polo sweatshirt',
        ],
      ),
    ).toBe(true);
  });

  it('reads the garment a name ends on', () => {
    expect(
      order(layersLine(tops('Magoo turtleneck sweater', 'White oxford shirt')), [
        'White oxford shirt',
        'Magoo turtleneck sweater',
      ]),
    ).toBe(true);
    expect(
      order(layersLine(tops('Grey crewneck cropped knit sweater', 'Pink ribbed knit camisole')), [
        'Pink ribbed knit camisole',
        'Grey crewneck cropped knit sweater',
      ]),
    ).toBe(true);
  });

  it('keeps the rack’s order between tops of one weight, and the outer layer last', () => {
    const line = layersLine([
      ...tops('White tee', 'Black vest'),
      { name: 'Wool coat', category: 'Outerwear' },
    ]);
    expect(order(line, ['White tee', 'Black vest', 'Wool coat'])).toBe(true);
  });

  it('puts a shirt under a dress, and a jumper over it', () => {
    const line = layersLine([
      { name: 'Grey crew jumper', category: 'Tops' },
      { name: 'Black slip dress', category: 'Dresses' },
      { name: 'White poplin shirt', category: 'Tops' },
    ]);
    expect(order(line, ['White poplin shirt', 'Black slip dress', 'Grey crew jumper'])).toBe(true);
  });
});
