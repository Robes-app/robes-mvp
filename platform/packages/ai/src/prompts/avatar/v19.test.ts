import { describe, expect, it } from 'vitest';
import * as v18 from './v18';
import {
  baseShorts,
  buildFrameRenderPrompt,
  buildRenderPrompt,
  CLOSED_ON_LINE,
  NO_BELT,
  OWN_BELT,
  VERSION,
} from './v19';

const twin = { face: true, figure: 'a slim frame.' };
// Liberty, 9 Dec 2026: "trenches now coming up without belts".
const trench = {
  name: 'Chartreuse trench coat',
  category: 'Outerwear',
  hasImage: true,
  shape: ['Belted', 'Longline'],
};
const boots = { name: 'Black wedge ankle boots', category: 'Shoes', hasImage: true };
const blazer = { name: 'Black velvet blazer', category: 'Outerwear', hasImage: true };
const trousers = { name: 'Black velvet trousers', category: 'Bottoms', hasImage: true };
const polo = { name: 'Off-white long-sleeve polo top', category: 'Tops', hasImage: true };

describe('avatar v19 — a coat keeps its own belt, and done up means done up (10 Dec 2026)', () => {
  it('is version 19', () => {
    expect(VERSION).toBe(19);
  });

  it('draws a listed piece’s own belt, on every look, and still adds no belt of its own', () => {
    for (const pieces of [
      [trench, boots],
      [polo, trench, boots],
      [polo, boots],
    ]) {
      const p = buildRenderPrompt('woman', pieces, twin);
      expect(v18.buildRenderPrompt('woman', pieces, twin)).toContain(NO_BELT);
      expect(p).not.toContain(NO_BELT);
      expect(p).toContain(OWN_BELT);
    }
    expect(buildFrameRenderPrompt('woman', [trench, boots], null, twin)).toContain(OWN_BELT);
  });

  it('marks the coat’s own line closed and fastens it as it fastens, belt and all', () => {
    for (const p of [
      buildRenderPrompt('woman', [trench, boots], twin),
      buildFrameRenderPrompt('woman', [trench, boots], null, twin),
    ]) {
      const lines = p.split('\n');
      const coat = lines.find(
        (l) => l.includes('the Chartreuse trench coat') && l.startsWith('- '),
      );
      expect(coat?.endsWith(CLOSED_ON_LINE)).toBe(true);
      expect(lines.find((l) => l.includes('ankle boots'))).not.toContain(CLOSED_ON_LINE);
      const fastened = lines.filter((l) => l.startsWith('FASTENED: '));
      expect(fastened).toHaveLength(1);
      expect(fastened[0]).toContain('its own belt or tie fastened only if it has one');
      expect(fastened[0]).toContain('Never add a belt');
      expect(fastened[0]).toContain('its collar, lapels, colour');
      expect(fastened[0]).not.toContain('whatever its photograph shows');
      expect(p).not.toContain('bare skin shows');
    }
  });

  it('closes the blazer, not the trousers, and names both open layers', () => {
    const p = buildRenderPrompt('woman', [blazer, trousers, trench], twin);
    expect(p).toContain(
      'so the Black velvet blazer and the Chartreuse trench coat are worn closed',
    );
    const closed = p.split('\n').filter((l) => l.endsWith(CLOSED_ON_LINE));
    expect(closed).toHaveLength(2);
  });

  it('leaves a coat over a top open as styled, with v18’s bare-skin rule for its neckline', () => {
    const look = [polo, trousers, trench, boots];
    const p = buildRenderPrompt('woman', look, twin);
    expect(p).not.toContain('FASTENED');
    expect(p).not.toContain(CLOSED_ON_LINE);
    expect(p).toBe(v18.buildRenderPrompt('woman', look, twin).replace(NO_BELT, OWN_BELT));
  });
});

describe('avatar v19 — nothing on her legs: she keeps the base shorts (Annie, 10 Dec 2026)', () => {
  const biker = {
    name: 'Double-breasted leather biker jacket',
    category: 'Outerwear',
    hasImage: true,
  };
  const trainers = { name: 'Metallic logo runner trainers', category: 'Shoes', hasImage: true };
  const skirt = { name: 'Black velvet midi pencil skirt', category: 'Bottoms', hasImage: true };
  const gownish = { name: 'Pale yellow balloon sleeve gown', category: 'Dresses', hasImage: true };
  const named = { name: 'Wide-leg trousers', hasImage: false };

  it('keeps the base shorts for a jacket alone, with shoes, and under a long coat', () => {
    for (const pieces of [[biker], [biker, trainers], [trench, boots]]) {
      const p = buildRenderPrompt('woman', pieces, twin);
      expect(p).toContain(baseShorts('woman'));
      expect(p.split('\n').filter((l) => l.startsWith('BASE SHORTS'))).toHaveLength(1);
    }
    expect(buildFrameRenderPrompt('woman', [biker, trainers], null, twin)).toContain(
      baseShorts('woman'),
    );
    expect(baseShorts('woman')).toContain('under a coat long enough to cover them');
  });

  it('comes after the garment list and its FASTENED line', () => {
    const lines = buildRenderPrompt('woman', [biker, trainers], twin).split('\n');
    const at = lines.findIndex((l) => l.startsWith('BASE SHORTS'));
    expect(lines[at - 1]?.startsWith('FASTENED: ')).toBe(true);
  });

  it('says nothing once a bottom, a dress or a named pair of trousers is on the look', () => {
    for (const pieces of [
      [biker, skirt],
      [gownish, boots],
      [biker, named],
    ]) {
      expect(buildRenderPrompt('woman', pieces, twin)).not.toContain('BASE SHORTS');
    }
  });

  it('speaks of him on a man', () => {
    expect(baseShorts('man')).toContain('his legs');
  });
});
