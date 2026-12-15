import type { StylistLook } from '@robes/contracts';
import { describe, expect, it } from 'vitest';
import { sendNeeds } from './send-ready';

const coat = '55555555-5555-4555-8555-555555555555';
const look = (position: number, over: Partial<StylistLook> = {}): StylistLook => ({
  id: `0000000${position}-0000-4000-8000-000000000000`,
  position,
  name: 'Camel',
  note: null,
  pieces: [{ pieceId: coat, role: null }],
  proposals: [],
  styling: {},
  tags: [],
  seasons: [],
  frame: { image: 'https://media.test/f.webp', status: 'ready', stale: false, model: 'robes' },
  sent: false,
  her: null,
  stills: {},
  ...over,
});
const pieces = [{ id: coat }] as never;

describe('what a set needs before it is sent', () => {
  it('is nothing once every look is named, holds her pieces and is drawn as it stands', () => {
    expect(sendNeeds({ looks: [look(0), look(1), look(2)], pieces })).toEqual([]);
  });

  it('names each look’s needs, a stale or pending drawing as no drawing', () => {
    const looks = [
      look(0, { name: ' ' }),
      look(1, { frame: { image: 'x', status: 'ready', stale: true, model: 'twin' } }),
      look(2, { pieces: [], frame: { image: null, status: 'pending', stale: false, model: null } }),
    ];
    expect(sendNeeds({ looks, pieces })).toEqual([
      { look: 1, needs: ['name'] },
      { look: 2, needs: ['picture'] },
      { look: 3, needs: ['pieces', 'picture'] },
    ]);
  });

  it('asks again for a rack holding a piece she has since deleted', () => {
    expect(sendNeeds({ looks: [look(0)], pieces: [] as never })).toEqual([
      { look: 1, needs: ['deleted'] },
    ]);
  });

  it('takes a rack of pieces to find alone (Annie, 11 Dec)', () => {
    const proposals = [{ key: 'p-loafers1', name: 'Loafers', category: 'Shoes' }] as never;
    expect(sendNeeds({ looks: [look(0, { pieces: [], proposals })], pieces })).toEqual([]);
  });
});
