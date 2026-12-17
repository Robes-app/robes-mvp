import { describe, expect, it } from 'vitest';
import { libertyState, PROMPT_COUNT, stageReached, wardrobeBox } from './index';

const box = (n: number, visit = 0) => wardrobeBox(n, 'styling', visit);

describe('wardrobeBox', () => {
  it('counts towards the next stage', () => {
    expect([0, 4, 5, 14, 15, 29, 30, 49].map((n) => [box(n)?.count, box(n)?.goal])).toEqual([
      [0, 5],
      [4, 5],
      [5, 15],
      [14, 15],
      [15, 30],
      [29, 30],
      [30, 50],
      [49, 50],
    ]);
  });

  it('starts, counts down within three, and holds the stage line in between', () => {
    expect(box(0)?.line).toEqual({ kind: 'stage', stage: 'look', remaining: null, start: true });
    expect(box(1)?.line).toEqual({ kind: 'stage', stage: 'look', remaining: null, start: true });
    expect(box(2)?.line).toEqual({ kind: 'stage', stage: 'look', remaining: 3, start: false });
    expect(box(4)?.line).toEqual({ kind: 'stage', stage: 'look', remaining: 1, start: false });
    expect(box(6)?.line).toEqual({
      kind: 'stage',
      stage: 'capsule',
      remaining: null,
      start: false,
    });
    expect(box(12)?.line).toEqual({ kind: 'stage', stage: 'capsule', remaining: 3, start: false });
    expect(box(15)?.line).toEqual({
      kind: 'stage',
      stage: 'occasions',
      remaining: null,
      start: false,
    });
  });

  it('turns a prompt per visit from 16 to 49 pieces', () => {
    expect(box(16, 0)?.line).toEqual({ kind: 'prompt', index: 0 });
    expect(box(38, 2)?.line).toEqual({ kind: 'prompt', index: 2 });
    expect(box(49, PROMPT_COUNT + 1)?.line).toEqual({ kind: 'prompt', index: 1 });
  });

  it('fills done stages, the current in proportion, later ones empty', () => {
    expect(box(0)?.fills).toEqual([0, 0, 0, 0]);
    expect(box(2)?.fills).toEqual([0.4, 0, 0, 0]);
    expect(box(5)?.fills).toEqual([1, 0, 0, 0]);
    expect(box(10)?.fills).toEqual([1, 0.5, 0, 0]);
    expect(box(40)?.fills).toEqual([1, 1, 1, 0.5]);
  });

  it('ends at fifty on Liberty: styling, ready, then retired', () => {
    expect(wardrobeBox(63, 'styling')).toMatchObject({
      phase: 'styling',
      count: 50,
      goal: 50,
      fills: [1, 1, 1, 1],
      line: { kind: 'styling' },
    });
    expect(wardrobeBox(50, 'ready')?.line).toEqual({ kind: 'ready' });
    expect(wardrobeBox(50, 'done')).toBeNull();
    // Below fifty the stylist's state doesn't matter: the count is live.
    expect(wardrobeBox(48, 'done')?.phase).toBe('progress');
  });

  it('reads the stylist looks', () => {
    expect(libertyState(0, 0)).toBe('styling');
    expect(libertyState(3, 1)).toBe('ready');
    expect(libertyState(3, 0)).toBe('done');
  });

  it('names a stage reached between two reads', () => {
    expect(stageReached(4, 5)).toBe('look');
    expect(stageReached(13, 31)).toBe('occasions');
    expect(stageReached(5, 6)).toBeNull();
    expect(stageReached(6, 4)).toBeNull();
  });
});
