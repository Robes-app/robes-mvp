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
