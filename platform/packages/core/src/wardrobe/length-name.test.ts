import { describe, expect, it } from 'vitest';
import { drawnLength, nameLength, pieceLength } from './length';

// Jenny, 9 Dec 2026: her "Black velvet midi pencil skirt", photographed on a hanger, drawn shorter
// each time she added a piece to the look.
const skirt = { label: 'Black velvet midi pencil skirt', category: 'Bottoms' };

describe('the length a name says (Annie, 10 Dec 2026)', () => {
  it('reads the name’s word within the piece’s family', () => {
    expect(nameLength(skirt)).toBe('midi');
    expect(nameLength({ label: 'Satin maxi skirt', category: 'Bottoms' })).toBe('ankle');
    expect(nameLength({ label: 'Cropped jeans', category: 'Bottoms' })).toBe('cropped');
    expect(nameLength({ label: 'Black cropped velvet jacket', category: 'Outerwear' })).toBe(
      'cropped',
    );
    expect(nameLength({ label: 'Camel maxi coat', category: 'Outerwear' })).toBe('ankle');
    expect(nameLength({ label: 'Floor-length silk gown', category: 'Dresses' })).toBe('floor');
    expect(nameLength({ label: 'Grey knee length shorts', category: 'Bottoms' })).toBe('knee');
  });

  it('says nothing for a name with no length, a word outside its family, or a piece with none', () => {
    expect(nameLength({ label: 'Black velvet pencil skirt', category: 'Bottoms' })).toBeNull();
    expect(nameLength({ label: 'Cropped wrap skirt', category: 'Bottoms' })).toBeNull();
    expect(nameLength({ label: 'Midi boots', category: 'Shoes' })).toBeNull();
    expect(nameLength({ label: null, category: 'Bottoms' })).toBeNull();
  });

  it('puts her own length first, then the name’s, and a rename changes it', () => {
    expect(pieceLength(skirt, 'ankle')).toBe('ankle');
    expect(pieceLength(skirt, null)).toBe('midi');
    expect(pieceLength(skirt, 'not-a-length')).toBe('midi');
    expect(pieceLength({ ...skirt, label: 'Black velvet maxi pencil skirt' }, null)).toBe('ankle');
    expect(drawnLength(skirt, pieceLength(skirt, null))).toBe('midi, the hem at mid-calf');
  });
});
