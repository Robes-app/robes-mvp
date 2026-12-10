import { describe, expect, it } from 'vitest';
import { RENDER_TRIALS, trialPrompt } from './render';

const byId = (id: string) => {
  const t = RENDER_TRIALS.find((x) => x.id === id);
  if (!t) throw new Error(`no trial ${id}`);
  return trialPrompt(t);
};

describe('render trials — the prompts they send', () => {
  it('have unique ids and say why each exists', () => {
    const ids = RENDER_TRIALS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of RENDER_TRIALS) expect(t.why.length).toBeGreaterThan(10);
  });

  it('draw every open layer with nothing under it done up, and never ask for bare skin there', () => {
    for (const id of [
      'coat-no-top',
      'belted-trench',
      'jacket-alone',
      'jacket-trainers',
      'coat-open-note',
      'blazer-no-top',
      'cardigan-alone',
    ]) {
      const p = byId(id);
      expect(p, id).toMatch(/^FASTENED: /m);
      expect(p, id).not.toContain('her bare skin shows');
    }
  });

  it('keep the neckline rule wherever a dress or top is on the look', () => {
    for (const id of ['plunge-gown', 'gown-under-coat', 'coat-over-top', 'bralette-blazer']) {
      const p = byId(id);
      expect(p, id).not.toMatch(/^FASTENED: /m);
    }
    expect(byId('coat-over-top')).toContain('her bare skin shows');
  });

  it('keep a coat’s own belt on every look of two pieces or more (one piece has no such list)', () => {
    for (const t of RENDER_TRIALS.filter((x) => x.pieces.length > 1))
      expect(trialPrompt(t), t.id).toContain('a trench coat’s own belt');
  });
});
