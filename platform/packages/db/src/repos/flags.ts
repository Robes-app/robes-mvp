import type { FeatureFlag } from '@robes/core';
import type { Db } from '../client';

export function flagsRepo(db: Db) {
  return {
    // Unknown flags are off: a typo must fail closed.
    async isEnabled(key: FeatureFlag): Promise<boolean> {
      const row = await db
        .selectFrom('featureFlags')
        .select('enabled')
        .where('key', '=', key)
        .executeTakeFirst();
      return row?.enabled ?? false;
    },

    // Which of these flags are on, in one read (the notify tick's per-email switches).
    async enabledAmong(keys: readonly FeatureFlag[]): Promise<Set<FeatureFlag>> {
      if (keys.length === 0) return new Set();
      const rows = await db
        .selectFrom('featureFlags')
        .select('key')
        .where('key', 'in', [...keys])
        .where('enabled', '=', true)
        .execute();
      return new Set(rows.map((r) => r.key as FeatureFlag));
    },
  };
}
