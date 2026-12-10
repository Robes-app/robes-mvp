import { describe, expect, it } from 'vitest';
import { drawnLength, lengthToConfirm, nameLength, pieceLength } from './length';

// Jenny, 9 Dec 2026: her "Black velvet midi pencil skirt", photographed on a hanger, drawn shorter
// each time she added a piece to the look.
const skirt = { label: 'Black velvet midi pencil skirt', category: 'Bottoms' };
// Scanned on 7 Dec, before reads stopped guessing lengths from hanger photos; and one after.
const old = { ...skirt, createdAt: '2026-12-07T16:09:51Z' };
const fresh = { ...skirt, createdAt: new Date('2026-12-10T09:00:00Z') };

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

  it('puts her own length first, then a trusted name’s, and a rename changes it', () => {
    expect(pieceLength(old, 'ankle')).toBe('ankle');
    expect(pieceLength(fresh, null)).toBe('midi');
    expect(pieceLength(fresh, 'not-a-length')).toBe('midi');
    expect(pieceLength({ ...fresh, label: 'Black velvet maxi pencil skirt' }, null)).toBe('ankle');
    expect(drawnLength(fresh, pieceLength(fresh, null))).toBe('midi, the hem at mid-calf');
  });

  it('leaves an older name’s guess to the photograph, and an undated piece too', () => {
    expect(pieceLength(old, null)).toBeNull();
    expect(pieceLength(skirt, null)).toBeNull();
    expect(pieceLength({ ...skirt, createdAt: 'nonsense' }, null)).toBeNull();
  });
});

describe('Is this midi? (Annie, 10 Dec 2026)', () => {
  it('asks about an older name’s length until she sets one', () => {
    expect(lengthToConfirm(old)).toBe('midi');
    expect(lengthToConfirm({ ...old, length: null })).toBe('midi');
    expect(lengthToConfirm({ ...old, length: 'ankle' })).toBeNull();
  });

  it('never asks about a trusted name, a name with no length or a piece with none', () => {
    expect(lengthToConfirm(fresh)).toBeNull();
    expect(lengthToConfirm({ ...old, label: 'Black velvet pencil skirt' })).toBeNull();
    expect(
      lengthToConfirm({ label: 'Midi boots', category: 'Shoes', createdAt: old.createdAt }),
    ).toBeNull();
  });
});
