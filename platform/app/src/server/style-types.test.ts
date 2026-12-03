import { readFileSync } from 'node:fs';
import { compareVersions } from '@robes/contracts';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./db', () => ({ repos: {} }));
const { clientStyleTypes, forClient, knowsStylesV2, STYLES_V2_APP_VERSION } = await import(
  './style-types'
);

const req = (version?: string) =>
  new Request('http://x', version ? { headers: { 'x-robes-app-version': version } } : {});

describe('style types across app versions', () => {
  it('treats the web and v2 builds as current, older phones as not', () => {
    expect(knowsStylesV2(req())).toBe(true);
    expect(knowsStylesV2(req('0.10.0'))).toBe(true);
    expect(knowsStylesV2(req('0.9.0'))).toBe(false);
    expect(knowsStylesV2(req('0.8.0'))).toBe(false);
  });

  it('is a version the phone app has reached, so this build reads v2', () => {
    const app = JSON.parse(
      readFileSync(new URL('../../../mobile/app.json', import.meta.url), 'utf8'),
    ) as { expo: { version: string } };
    expect(compareVersions(app.expo.version, STYLES_V2_APP_VERSION)).toBeGreaterThanOrEqual(0);
  });

  it('gives an older build her picks in today’s names, and the round trip lands home', () => {
    const hers = ['Magpie', 'Off Duty', 'Tomboy'];
    const old = clientStyleTypes(hers, 'woman', false);
    expect(old).toEqual(['Eclectic', 'Utility', 'Heritage']);
    expect(clientStyleTypes(old, 'woman', true)).toEqual(hers);
    const dna = { types: hers, gender: 'woman', brands: [] };
    expect(forClient(dna, req('0.8.0')).types).toEqual(old);
    expect(forClient(dna, req())).toBe(dna);
    // His names are today's either way.
    expect(clientStyleTypes(['Utility'], 'man', false)).toEqual(['Utility']);
  });
});
