import { STAGE_AT, WARDROBE_STAGES, type WardrobeStage } from '@robes/core/wardrobe-box';
import { sql } from 'kysely';
import type { Db } from '../client';

// Worker side of the email sequence (notifyFn). Set-based: one query per concern per page of
// recipients, never one per person.
export function notifierRepo(db: Db) {
  return {
    // Onboarded people with an unsuppressed address, in id order for keyset paging.
    recipients(opts: { afterId?: string | undefined; limit: number }) {
      let q = db
        .selectFrom('users as u')
        .innerJoin('profiles as p', 'p.id', 'u.id')
        .leftJoin('emailSuppressions as s', (j) =>
          j.on(sql<boolean>`s.email = u.email::extensions.citext`),
        )
        .select([
          'u.id',
          'u.email',
          'p.firstName',
          'p.timezone',
          'p.notificationPrefs',
          'u.createdAt',
        ])
        .where('p.onboardedAt', 'is not', null)
        .where('s.email', 'is', null)
        .orderBy('u.id')
        .limit(opts.limit);
      if (opts.afterId) q = q.where('u.id', '>', opts.afterId);
      return q.execute();
    },

    // `hideTravel`: while trips are hidden, a trip-placed look is no planned day (legacy hideTravel).
    async state(
      userIds: readonly string[],
      plan: { from: string; to: string },
      opts: { hideTravel?: boolean; onceKinds?: readonly string[] } = {},
    ) {
      if (userIds.length === 0) {
        return {
          ledger: [],
          ideas: [],
          liberty: [],
          pieces: [],
          looks: [],
          plan: [],
          overnight: [],
          models: [],
          started: [],
          onceSent: [],
        };
      }
      const ids = [...userIds];
      const [
        ledger,
        ideas,
        liberty,
        pieces,
        looks,
        planRows,
        overnight,
        models,
        started,
        onceSent,
      ] = await Promise.all([
        db
          .selectFrom('notifications')
          .select(['userId', 'kind', 'ref', 'sentAt'])
          .where('userId', 'in', ids)
          .where('sentAt', '>', sql<Date>`now() - interval '30 days'`)
          .execute(),
        db
          .selectFrom('artifacts as ar')
          .distinctOn('ar.userId')
          .select([
            'ar.userId',
            'ar.id',
            'ar.title',
            'ar.createdAt',
            // A suggested-look set (look states) keeps its frames on its looks, not in data.images.
            sql<boolean>`ar.data ? 'set'`.as('isSet'),
            sql<number>`case when ar.data ? 'set' then (
              select count(*)::int from app.looks l
              join app.assets a on a.id = l.frame_asset_id and a.user_id = l.user_id
              where l.user_id = ar.user_id and l.set_id = ar.id and l.deleted_at is null
                and a.status = 'ready')
            else (select count(*)::int from jsonb_array_elements(coalesce(ar.data->'images', '[]'::jsonb)) f
              where f->>'status' = 'ready') end`.as('readyFrames'),
          ])
          .where('ar.userId', 'in', ids)
          .where('ar.type', '=', 'idea')
          .where('ar.deletedAt', 'is', null)
          // A stylist's set has its own note (liberty_ready, below), never "looks ready".
          .where(sql<boolean>`coalesce(ar.data->>'source', '') <> 'stylist'`)
          .where('ar.createdAt', '>', sql<Date>`now() - interval '48 hours'`)
          .orderBy('ar.userId')
          .orderBy('ar.createdAt', 'desc')
          .execute(),
        // Liberty's newest set from the last week (the record her send writes), with how many
        // of its looks still wait in Suggested (Annie, 15 Dec 2026).
        db
          .selectFrom('artifacts as ar')
          .distinctOn('ar.userId')
          .select([
            'ar.userId',
            'ar.id',
            'ar.createdAt as sentAt',
            sql<number>`(select count(*)::int from app.looks l
                where l.user_id = ar.user_id and l.set_id = ar.id and l.source = 'stylist'
                  and l.status = 'suggested' and l.deleted_at is null)`.as('waiting'),
          ])
          .where('ar.userId', 'in', ids)
          .where('ar.type', '=', 'idea')
          .where('ar.deletedAt', 'is', null)
          .where(sql<boolean>`ar.data->>'source' = 'stylist'`)
          .where('ar.createdAt', '>', sql<Date>`now() - interval '7 days'`)
          .orderBy('ar.userId')
          .orderBy('ar.createdAt', 'desc')
          .execute(),
        // Her pieces: the ready ones (week one's counts) and every live one, as the wardrobe
        // box counts them, with when she added her 5th, 15th, 30th and 50th.
        db
          .selectFrom('wardrobeItems')
          .select([
            'userId',
            sql<number>`(count(*) filter (where status = 'ready'))::int`.as('ready'),
            sql<number>`count(*)::int`.as('owned'),
            ...WARDROBE_STAGES.map((stage) =>
              sql<Date | null>`(array_agg(created_at order by created_at, id))[${sql.lit(
                STAGE_AT[stage],
              )}]`.as(stage),
            ),
          ])
          .where('userId', 'in', ids)
          .where('deletedAt', 'is', null)
          .groupBy('userId')
          .execute(),
        db
          .selectFrom('looks')
          .select([
            'userId',
            sql<number>`count(*)::int`.as('n'),
            sql<string>`(array_agg(id::text order by created_at desc))[1]`.as('newestId'),
            sql<string>`(array_agg(name order by created_at desc))[1]`.as('newestName'),
          ])
          .where('userId', 'in', ids)
          .where('status', '=', 'saved')
          .where('deletedAt', 'is', null)
          .groupBy('userId')
          .execute(),
        db
          .selectFrom('plannedDays as d')
          .innerJoin('looks as l', (j) =>
            j.onRef('l.id', '=', 'd.lookId').onRef('l.userId', '=', 'd.userId'),
          )
          .select([
            'd.userId',
            sql<string>`d.day_date::text`.as('date'),
            'l.name as lookName',
            'd.activity',
            'd.slot',
            sql<boolean>`exists (select 1 from app.wears w where w.user_id = d.user_id and w.look_id = d.look_id and w.worn_on = d.day_date)`.as(
              'worn',
            ),
          ])
          .where('d.userId', 'in', ids)
          .where('d.deletedAt', 'is', null)
          .where('l.deletedAt', 'is', null)
          .where('d.dayDate', '>=', sql<Date>`${plan.from}::date`)
          .where('d.dayDate', '<=', sql<Date>`${plan.to}::date`)
          .$if(opts.hideTravel === true, (q) => q.where('l.source', '<>', 'travel'))
          .execute(),
        // Overnight Today looks (M5 task 3) in the same date window, for the morning cue.
        db
          .selectFrom('artifacts')
          .select(['userId', 'id', sql<string>`data->>'date'`.as('date'), 'subtitle as headline'])
          .where('userId', 'in', ids)
          .where('type', '=', 'daily_look')
          .where('deletedAt', 'is', null)
          .where(sql<boolean>`data->>'overnight' = 'true'`)
          .where(sql<boolean>`data->>'date' between ${plan.from} and ${plan.to}`)
          .execute(),
        // Who has filed a model (the look_waiting nudge is for those who haven't).
        db.selectFrom('avatars').select('userId').where('userId', 'in', ids).execute(),
        // Who has filed a piece or styled one, ever (first_piece is for those who haven't).
        db
          .selectFrom('wardrobeItems')
          .select('userId')
          .where('userId', 'in', ids)
          .union(
            db
              .selectFrom('artifacts')
              .select('userId')
              .where('userId', 'in', ids)
              .where('type', '=', 'idea'),
          )
          .execute(),
        // Once-ever kinds she has been sent, whenever: the ledger window above is 30 days.
        db
          .selectFrom('notifications')
          .select(['userId', 'kind'])
          .distinct()
          .where('userId', 'in', ids)
          .where('kind', 'in', [...(opts.onceKinds ?? ['-'])])
          .execute(),
      ]);
      return {
        ledger,
        ideas,
        liberty,
        pieces: pieces.map((p) => ({
          userId: p.userId,
          ready: p.ready,
          owned: p.owned,
          reachedAt: Object.fromEntries(
            WARDROBE_STAGES.flatMap((k) => (p[k] ? [[k, p[k]]] : [])),
          ) as Partial<Record<WardrobeStage, Date>>,
        })),
        looks,
        plan: planRows,
        overnight,
        models,
        started,
        onceSent,
      };
    },

    // One person's address and prefs for a transactional mail; nothing when she can't be mailed.
    recipient(userId: string) {
      return db
        .selectFrom('users as u')
        .innerJoin('profiles as p', 'p.id', 'u.id')
        .leftJoin('emailSuppressions as s', (j) =>
          j.on(sql<boolean>`s.email = u.email::extensions.citext`),
        )
        .select(['u.id', 'u.email', 'p.notificationPrefs'])
        .where('u.id', '=', userId)
        .where('s.email', 'is', null)
        .executeTakeFirst();
    },

    // The ledger is written before sending, so a re-run or a second worker can never mail twice.
    async claim(
      userId: string,
      kind: string,
      ref: string,
      channel: 'email' | 'push' = 'email',
    ): Promise<boolean> {
      const row = await db
        .insertInto('notifications')
        .values({ userId, kind, ref, channel })
        .onConflict((oc) => oc.columns(['userId', 'kind', 'ref', 'channel']).doNothing())
        .returning('id')
        .executeTakeFirst();
      return row !== undefined;
    },

    // Test pushes Admin asked for in the last hour and not yet sent (`push_tests`); an older one has
    // missed its moment and is left unsent.
    pendingTestPushes(now: Date) {
      return db
        .selectFrom('pushTests')
        .select(['id', 'userId', 'kind'])
        .where('sentAt', 'is', null)
        .where('createdAt', '>', new Date(now.getTime() - 60 * 60 * 1000))
        .orderBy('createdAt')
        .limit(50)
        .execute();
    },

    // Written before sending, as the ledger is, so two ticks never send one test twice.
    async claimTestPush(id: string, devices: number): Promise<boolean> {
      const res = await db
        .updateTable('pushTests')
        .set({ sentAt: sql`now()`, devices })
        .where('id', '=', id)
        .where('sentAt', 'is', null)
        .executeTakeFirst();
      return res.numUpdatedRows > 0n;
    },

    async releaseTestPush(id: string): Promise<void> {
      await db
        .updateTable('pushTests')
        .set({ sentAt: null, devices: null })
        .where('id', '=', id)
        .execute();
    },

    // The transport failed: give the claim back so the next tick retries.
    async release(
      userId: string,
      kind: string,
      ref: string,
      channel: 'email' | 'push' = 'email',
    ): Promise<void> {
      await db
        .deleteFrom('notifications')
        .where('userId', '=', userId)
        .where('kind', '=', kind)
        .where('ref', '=', ref)
        .where('channel', '=', channel)
        .execute();
    },
  };
}
