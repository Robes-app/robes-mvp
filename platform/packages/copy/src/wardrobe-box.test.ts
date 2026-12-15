import { describe, expect, it } from 'vitest';
import { wardrobeBox, wardrobeBoxLine } from './home';

describe('wardrobeBoxLine', () => {
  it('words each state as the PRD', () => {
    const stage = (
      stage: 'look' | 'capsule' | 'occasions',
      remaining: number | null,
      start = false,
    ) => wardrobeBoxLine({ kind: 'stage', stage, remaining, start });
    expect(stage('look', null, true)).toEqual({
      roman: 'Start with the basics.',
      italic: 'Build your first look.',
    });
    expect(stage('look', 3).roman).toBe('Three more pieces.');
    expect(stage('look', 1).roman).toBe('One more piece.');
    expect(stage('capsule', null)).toEqual({
      roman: 'Add your staples.',
      italic: 'Create a capsule wardrobe.',
    });
    expect(stage('capsule', 2).roman).toBe('Two more pieces.');
    expect(stage('occasions', null)).toEqual({
      roman: 'At thirty pieces.',
      italic: 'Style looks for every occasion.',
    });
    expect(wardrobeBoxLine({ kind: 'prompt', index: 6 })).toEqual({
      roman: 'Never worn?',
      italic: 'It counts.',
    });
    expect(wardrobeBoxLine({ kind: 'styling' })).toEqual({
      roman: null,
      italic: 'Liberty is styling your three looks.',
    });
    expect(wardrobeBoxLine({ kind: 'ready' }).italic).toBe('Your three looks are ready.');
    expect(wardrobeBox.counter(6, 15)).toBe('6 / 15');
  });
});
