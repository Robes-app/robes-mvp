import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

// dbmate keys a migration by its version alone: two files with one version apply the first and
// skip the second wherever the first already ran (home_country and look_render_anchor shared
// 20261214100000, 14 Dec 2026). Every file needs its own version.
const dir = fileURLToPath(new URL('../../../../db/migrations', import.meta.url));

test('every migration has its own version', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql'));
  expect(files.length).toBeGreaterThan(0);
  const byVersion = new Map<string, string[]>();
  for (const f of files) {
    const version = /^(\d+)_/.exec(f)?.[1];
    expect(version, `${f} has no version`).toBeDefined();
    byVersion.set(version as string, [...(byVersion.get(version as string) ?? []), f]);
  }
  const clashes = [...byVersion.values()].filter((names) => names.length > 1);
  expect(clashes).toEqual([]);
});
