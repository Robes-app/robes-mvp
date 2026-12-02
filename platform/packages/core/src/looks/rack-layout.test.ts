import { describe, expect, it } from 'vitest';
import { rackLayoutFor } from './rack-layout';

const photo = { status: 'ready' } as const;
const failed = { status: 'failed' } as const;
const pending = { status: 'pending' } as const;
const built = { status: 'saved', composedByRobes: false };
const robes = { status: 'suggested', composedByRobes: true };

describe('rackLayoutFor', () => {
  // Annie, 2 Dec: a draft opens on the list, even one Robes made with every photograph.
  it('opens a draft on the list, whoever made it', () => {
    expect(rackLayoutFor({ status: 'draft', composedByRobes: true }, [photo, photo, photo])).toBe(
      'list',
    );
    expect(rackLayoutFor({ status: 'draft', composedByRobes: false }, [photo])).toBe('list');
  });

  it('opens a look she built on the list, photographs or not', () => {
    expect(rackLayoutFor(built, [photo, photo, photo])).toBe('list');
  });

  it('opens a look Robes made on the tiles when its pieces have photographs', () => {
    expect(rackLayoutFor(robes, [photo, photo, photo, photo, photo])).toBe('grid');
  });

  it('keeps the tiles with two in five missing', () => {
    expect(rackLayoutFor(robes, [photo, photo, photo, null, undefined])).toBe('grid');
  });

  it('opens on the list once more than two in five have no photograph', () => {
    expect(rackLayoutFor(robes, [photo, photo, null, null, null])).toBe('list');
    expect(rackLayoutFor(robes, [null, null, null, null])).toBe('list');
    expect(rackLayoutFor(robes, [photo, null])).toBe('list');
  });

  it('counts a failed photograph as none, and one still being made as on its way', () => {
    expect(rackLayoutFor(robes, [failed, failed, failed, photo, photo])).toBe('list');
    expect(rackLayoutFor(robes, [pending, pending, pending, photo, photo])).toBe('grid');
  });

  it('has nothing to tile before the first piece', () => {
    expect(rackLayoutFor(robes, [])).toBe('list');
  });
});
