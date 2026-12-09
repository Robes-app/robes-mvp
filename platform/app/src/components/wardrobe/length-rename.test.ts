import { wardrobe } from '@robes/copy';
import { expect, test, vi } from 'vitest';
import { lengthRenameToast } from './length-rename';

const skirt = { label: 'Navy satin midi skirt', category: 'Bottoms', categoryL2: 'Skirts' };

// Plan 2026-12-08-piece-length: a length her name contradicts is offered renamed, with Rename.
// Native twin: mobile/__tests__/wardrobe.test.tsx (the Length drawer and its rename toast).
test('an ankle length on a midi skirt offers the maxi name, and Rename hands it over', () => {
  const rename = vi.fn();
  const offer = lengthRenameToast(skirt, { length: 'ankle' }, rename);
  expect(offer?.message).toBe(wardrobe.length.renameOffer('Navy satin maxi skirt'));
  expect(offer?.action?.label).toBe(wardrobe.length.rename);
  expect(rename).not.toHaveBeenCalled();
  offer?.action?.onAction();
  expect(rename).toHaveBeenCalledWith('Navy satin maxi skirt');
});

test('nothing is offered when the name holds no length word, agrees, or the length is cleared', () => {
  const rename = vi.fn();
  expect(
    lengthRenameToast({ ...skirt, label: 'Navy satin skirt' }, { length: 'ankle' }, rename),
  ).toBeNull();
  expect(lengthRenameToast(skirt, { length: 'midi' }, rename)).toBeNull();
  expect(lengthRenameToast(skirt, { length: null }, rename)).toBeNull();
  expect(lengthRenameToast(skirt, { label: 'Navy satin midi skirt' }, rename)).toBeNull();
  expect(lengthRenameToast(skirt, undefined, rename)).toBeNull();
});
