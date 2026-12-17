import { nextDaySlot } from '@robes/core/calendar';
import { type Kysely, sql } from 'kysely';
import type { Db } from '../client';
import type { DB } from '../database.types';
import type { UserId } from '../ids';

// Calendar days are read as text so no timezone can move them (CLAUDE.md rule 23).
const dayDate = sql<string>`day_date::text`;
// Whether she wore this look on this day: a wear on the same look and date.
const wornHere = (t: string) =>
  sql<boolean>`exists (select 1 from app.wears w where w.user_id = ${sql.ref(`${t}.user_id`)} and w.look_id = ${sql.ref(`${t}.look_id`)} and w.worn_on = ${sql.ref(`${t}.day_date`)})`;

const ENTRY_COLUMNS = [
  'id',
  'lookId',
  'slot',
  'pinned',
  'status',
  'activity',
  'position',
  'createdAt',
] as const;

export interface DayPlace {
  city: string;
  country: string | null;
  lat: number;
  lon: number;
}

export type PlanSlot = 'morning' | 'day' | 'evening';

// The slot Robes gives `lookId` joining `day` (nextDaySlot), or the entry it already has there:
// a look already on the day keeps its entry, whatever its time.
export async function slotOnDay(
  db: Kysely<DB>,
  userId: UserId,
  lookId: string,
  day: string,
): Promise<{ existing: string } | { slot: PlanSlot }> {
  const rows = await db
    .selectFrom('plannedDays')
    .select(['id', 'lookId', 'slot'])
    .where('userId', '=', userId)
    .where('dayDate', '=', sql<Date>`${day}::date`)
    .where('sourceKind', '=', 'look')
    .where('deletedAt', 'is', null)
    .orderBy('position')
    .orderBy('createdAt')
    .execute();
  const mine = rows.find((r) => r.lookId === lookId);
  if (mine) return { existing: mine.id };
  return { slot: nextDaySlot(rows.map((r) => r.slot)) };
}

// Plan: looks pinned to days (M5 task 4). All derivation is server-side; clients never sweep.
export function planRepo(db: Db) {
  const active = () =>
    db.selectFrom('plannedDays').where('deletedAt', 'is', null).where('sourceKind', '=', 'look');

  const entry = (userId: UserId, id: string) =>
    active()
      .select([...ENTRY_COLUMNS, dayDate.as('dayDate'), wornHere('planned_days').as('worn')])
      .where('userId', '=', userId)
      .where('id', '=', id)
      .executeTakeFirst();

  return {
    // Entries on [from, to] whose look still exists, in day then slot order.
    range(userId: UserId, from: string, to: string) {
      return db
        .selectFrom('plannedDays as p')
        .innerJoin('looks as l', (j) =>
          j.onRef('l.id', '=', 'p.lookId').onRef('l.userId', '=', 'p.userId'),
        )
        .select([
          'p.id',
          'p.lookId',
          'p.slot',
          'p.pinned',
          'p.status',
          'p.activity',
          'p.position',
          'p.createdAt',
          sql<string>`p.day_date::text`.as('dayDate'),
          wornHere('p').as('worn'),
        ])
        .where('p.userId', '=', userId)
        .where('p.deletedAt', 'is', null)
        .where('p.sourceKind', '=', 'look')
        .where('l.deletedAt', 'is', null)
        .where('p.dayDate', '>=', sql<Date>`${from}::date`)
        .where('p.dayDate', '<=', sql<Date>`${to}::date`)
        .orderBy('p.dayDate')
        .orderBy('p.position')
        .orderBy(sql`case p.slot when 'day' then 0 else 1 end`)
        .orderBy('p.createdAt')
        .execute();
    },

    get: entry,

    // Pins a look to each day; a look already on that day and slot keeps its entry (idempotent).
    async pin(
      userId: UserId,
      lookId: string,
      days: readonly string[],
      opts: { slot?: PlanSlot | undefined; activity?: string | null | undefined },
    ) {
      return db.transaction().execute(async (trx) => {
        // Only a saved look reaches a day (legacy 2026-10-10): a suggestion or a draft is saved first.
        const look = await trx
          .selectFrom('looks')
          .select(['id'])
          .where('userId', '=', userId)
          .where('id', '=', lookId)
          .where('status', '=', 'saved')
          .where('deletedAt', 'is', null)
          .executeTakeFirst();
        if (!look) return undefined;
        const pieces = await trx
          .selectFrom('lookPieces')
          .select('wardrobeItemId')
          .where('userId', '=', userId)
          .where('lookId', '=', lookId)
          .orderBy('position')
          .execute();
        // A named day lends its name to the look she pins there.
        const named = days.length
          ? await trx
              .selectFrom('dayNames')
              .select([dayDate.as('dayDate'), 'name'])
              .where('userId', '=', userId)
              .where(sql<boolean>`day_date = any(${days}::date[])`)
              .execute()
          : [];
        const nameOf = new Map(named.map((n) => [n.dayDate, n.name]));
        const ids: string[] = [];
        for (const day of days) {
          // With no slot asked for, Robes picks one (nextDaySlot), and a look already on the day
          // keeps its entry.
          let slot = opts.slot;
          if (!slot) {
            const picked = await slotOnDay(trx, userId, lookId, day);
            if ('existing' in picked) {
              ids.push(picked.existing);
              continue;
            }
            slot = picked.slot;
          }
          // A new look joins the end of the day, so her order holds within a time.
          const next = sql<number>`coalesce((select max(q.position) + 1 from app.planned_days q where q.user_id = ${userId} and q.day_date = ${day}::date and q.deleted_at is null), 0)`;
          const row = await trx
            .insertInto('plannedDays')
            .values({
              userId,
              dayDate: day,
              sourceKind: 'look',
              lookId,
              slot,
              pinned: true,
              activity: opts.activity ?? nameOf.get(day) ?? null,
              itemIds: pieces.map((p) => p.wardrobeItemId),
              position: next,
            })
            .onConflict((oc) =>
              oc
                .columns(['userId', 'lookId', 'dayDate', 'slot'])
                .where('lookId', 'is not', null)
                .where('deletedAt', 'is', null)
                .doUpdateSet({ updatedAt: sql`now()` }),
            )
            .returning('id')
            .executeTakeFirstOrThrow();
          ids.push(row.id);
        }
        return ids;
      });
    },

    async update(
      userId: UserId,
      id: string,
      fields: { activity?: string | null | undefined; slot?: PlanSlot | undefined },
    ) {
      const values = {
        ...(fields.activity !== undefined ? { activity: fields.activity } : {}),
        ...(fields.slot !== undefined ? { slot: fields.slot } : {}),
      };
      if (Object.keys(values).length === 0) return entry(userId, id);
      const res = await db
        .updateTable('plannedDays')
        .set(values)
        .where('userId', '=', userId)
        .where('id', '=', id)
        .where('deletedAt', 'is', null)
        .where('sourceKind', '=', 'look')
        .executeTakeFirst();
      return res.numUpdatedRows > 0n ? entry(userId, id) : undefined;
    },

    // Make one of the day's looks its OOTD (position 0); the others keep their order behind it.
    // Returns false when the entry is not hers or not on that day.
    async setOotd(userId: UserId, day: string, entryId: string): Promise<boolean> {
      return db.transaction().execute(async (trx) => {
        const rows = await trx
          .selectFrom('plannedDays')
          .select(['id'])
          .where('userId', '=', userId)
          .where('dayDate', '=', sql<Date>`${day}::date`)
          .where('sourceKind', '=', 'look')
          .where('deletedAt', 'is', null)
          .orderBy('position')
          .orderBy(sql`case slot when 'day' then 0 else 1 end`)
          .orderBy('createdAt')
          .execute();
        if (!rows.some((r) => r.id === entryId)) return false;
        const order = [entryId, ...rows.map((r) => r.id).filter((id) => id !== entryId)];
        for (const [position, id] of order.entries()) {
          await trx
            .updateTable('plannedDays')
            .set({ position })
            .where('userId', '=', userId)
            .where('id', '=', id)
            .execute();
        }
        return true;
      });
    },

    // Where she is on each day of [from, to] that is not home.
    async places(userId: UserId, from: string, to: string) {
      const rows = await db
        .selectFrom('dayPlaces')
        .select([dayDate.as('dayDate'), 'city', 'country', 'lat', 'lon'])
        .where('userId', '=', userId)
        .where('dayDate', '>=', sql<Date>`${from}::date`)
        .where('dayDate', '<=', sql<Date>`${to}::date`)
        .orderBy('dayDate')
        .execute();
      return rows.map((r) => ({
        dayDate: r.dayDate,
        city: r.city,
        country: r.country,
        lat: Number(r.lat),
        lon: Number(r.lon),
      }));
    },

    // Sets where she is on a day; null puts her back home (the row goes, nothing to undo).
    async setPlace(userId: UserId, day: string, place: DayPlace | null): Promise<void> {
      if (place === null) {
        await db
          .deleteFrom('dayPlaces')
          .where('userId', '=', userId)
          .where('dayDate', '=', sql<Date>`${day}::date`)
          .execute();
        return;
      }
      const values = { city: place.city, country: place.country, lat: place.lat, lon: place.lon };
      await db
        .insertInto('dayPlaces')
        .values({ userId, dayDate: day, ...values })
        .onConflict((oc) => oc.columns(['userId', 'dayDate']).doUpdateSet(values))
        .execute();
    },

    // Her names for the days on [from, to], with or without looks on them.
    names(userId: UserId, from: string, to: string) {
      return db
        .selectFrom('dayNames')
        .select([dayDate.as('dayDate'), 'name'])
        .where('userId', '=', userId)
        .where('dayDate', '>=', sql<Date>`${from}::date`)
        .where('dayDate', '<=', sql<Date>`${to}::date`)
        .orderBy('dayDate')
        .execute();
    },

    // Names a day (null clears it); every look on it carries the name, as before day names existed.
    async nameDay(userId: UserId, day: string, name: string | null): Promise<void> {
      await db.transaction().execute(async (trx) => {
        if (name === null) {
          await trx
            .deleteFrom('dayNames')
            .where('userId', '=', userId)
            .where('dayDate', '=', sql<Date>`${day}::date`)
            .execute();
        } else {
          await trx
            .insertInto('dayNames')
            .values({ userId, dayDate: day, name })
            .onConflict((oc) => oc.columns(['userId', 'dayDate']).doUpdateSet({ name }))
            .execute();
        }
        await trx
          .updateTable('plannedDays')
          .set({ activity: name })
          .where('userId', '=', userId)
          .where('dayDate', '=', sql<Date>`${day}::date`)
          .where('sourceKind', '=', 'look')
          .where('deletedAt', 'is', null)
          .execute();
      });
    },

    // Unpin (soft); undone by restore unless the same look was pinned there again meanwhile.
    async remove(userId: UserId, id: string): Promise<boolean> {
      const res = await db
        .updateTable('plannedDays')
        .set({ deletedAt: sql`now()` })
        .where('userId', '=', userId)
        .where('id', '=', id)
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      return res.numUpdatedRows > 0n;
    },

    async restore(userId: UserId, id: string): Promise<boolean> {
      try {
        const res = await db
          .updateTable('plannedDays')
          .set({ deletedAt: null })
          .where('userId', '=', userId)
          .where('id', '=', id)
          .where('deletedAt', 'is not', null)
          .executeTakeFirst();
        return res.numUpdatedRows > 0n;
      } catch (err) {
        // 23505: the look is already back on that day; the undo has nothing left to do.
        if ((err as { code?: string }).code === '23505') return true;
        throw err;
      }
    },
  };
}
