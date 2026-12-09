import { describe, expect, it } from 'vitest';
import {
  drawnLength,
  LENGTH_FAMILIES,
  lengthChoicesOf,
  lengthFamilyOf,
  lengthOf,
  renameFor,
} from './length';

// Jenny's pieces, 7 Dec 2026.
const skirt = { label: 'Navy satin midi skirt', category: 'Bottoms', categoryL2: 'Skirts' };
const jacket = {
  label: 'Black cropped velvet jacket',
  category: 'Outerwear',
  categoryL2: 'Jackets',
};
const trousers = { label: 'Black velvet trousers', category: 'Bottoms', categoryL2: 'Trousers' };

describe('a piece’s length (plan 2026-12-08-piece-length)', () => {
  it('finds the family from the type, then the legacy category and the name', () => {
    expect(lengthFamilyOf(skirt)).toBe('skirt');
    expect(lengthFamilyOf(jacket)).toBe('upper');
    expect(lengthFamilyOf({ category: 'Outerwear', categoryL2: 'Coats' })).toBe('coat');
    expect(lengthFamilyOf({ category: 'Knitwear', categoryL3: 'Knit dress' })).toBe('skirt');
    expect(lengthFamilyOf({ category: 'Bottoms', categoryL2: 'Shorts' })).toBe('shorts');
    expect(lengthFamilyOf({ label: 'Camel trench', category: 'Outerwear' })).toBe('coat');
    expect(lengthFamilyOf({ label: 'Denim shorts', category: 'Bottoms' })).toBe('shorts');
    expect(lengthFamilyOf({ label: 'Pleated skirt', category: 'Bottoms' })).toBe('skirt');
    expect(lengthFamilyOf({ label: 'Wide jeans', category: 'Bottoms' })).toBe('leg');
  });

  it('offers no length for shoes, bags or jewellery', () => {
    expect(lengthFamilyOf({ category: 'Shoes', categoryL2: 'Boots' })).toBeNull();
    expect(lengthFamilyOf({ category: 'Bags' })).toBeNull();
    expect(lengthChoicesOf({ category: 'Accessories', categoryL2: 'Belts' })).toEqual([]);
  });

  it('gives shorts Short, Knee and Capri (Annie, 8 Dec)', () => {
    expect(LENGTH_FAMILIES.shorts).toEqual(['short', 'knee', 'capri']);
  });

  it('draws "cropped" by the family', () => {
    expect(drawnLength(jacket, 'cropped')).toContain('above the natural waist');
    expect(drawnLength(trousers, 'cropped')).toContain('above the ankle');
    expect(drawnLength(skirt, 'ankle')).toBe('ankle-length, the hem at the ankle');
    expect(drawnLength(skirt, 'cropped')).toBeNull();
    expect(drawnLength(skirt, null)).toBeNull();
  });

  it('reads a stored answer leniently', () => {
    expect(lengthOf('midi')).toBe('midi');
    expect(lengthOf('very long')).toBeNull();
    expect(lengthOf(null)).toBeNull();
  });

  it('suggests a name that agrees, swapping only the length word', () => {
    expect(renameFor(skirt, 'ankle')).toBe('Navy satin maxi skirt');
    expect(renameFor(skirt, 'knee')).toBe('Navy satin knee-length skirt');
    expect(renameFor(jacket, 'hip')).toBe('Black velvet jacket');
    expect(renameFor({ label: 'Cropped jeans', categoryL2: 'Jeans' }, 'full')).toBe('Jeans');
  });

  it('offers nothing when the name agrees or holds no length word', () => {
    expect(renameFor(skirt, 'midi')).toBeNull();
    expect(renameFor({ ...skirt, label: 'Navy maxi skirt' }, 'floor')).toBeNull();
    expect(renameFor(trousers, 'cropped')).toBeNull();
    expect(renameFor({ label: 'Mini bag', category: 'Bags' }, 'midi')).toBeNull();
  });
});
