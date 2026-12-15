import { describe, expect, it } from 'vitest';
import { REDRAW_TRIALS } from './redraw';

describe('redraw trials', () => {
  it('every step changes the rack', () => {
    for (const t of REDRAW_TRIALS) {
      let rack = t.before.map((p) => p.name).join('|');
      for (const s of t.steps) {
        const next = s.pieces.map((p) => p.name).join('|');
        expect(next, t.id).not.toBe(rack);
        rack = next;
      }
    }
  });
});
