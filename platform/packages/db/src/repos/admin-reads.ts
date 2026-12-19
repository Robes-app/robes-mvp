import { isIP } from 'node:net';
import { sql } from 'kysely';
import type { Db } from '../client';
import { NotAdmin } from '../errors';
import type { UserId } from '../ids';
import { collectEmailEngagement } from './admin-emails';
import { collectMetrics } from './admin-metrics';
import { collectRecords } from './admin-records';
import { decodeUserCursor, encodeUserCursor, USER_SORTS, type UserSort } from './admin-user-sort';
import { afterCursor, toPage } from './paging';

// Who is reading, from where: every admin read of user data leaves an audit row (SEC-11).
export interface AdminActor {
  admin: UserId;
  ip: string;
}

const JOB_LIMIT = 20;

// Admin-only reads and writes. Each method re-checks the actor is an admin before touching data,
// then audits, so a wiring mistake in a route can't leak or silently read.
export function adminReadsRepo(db: Db) {
  async function authorise(actor: AdminActor): Promise<void> {
    const row = await db
      .selectFrom('adminUsers')
      .select('role')
      .where('userId', '=', actor.admin)
      .executeTakeFirst();
    if (row?.role !== 'admin') throw new NotAdmin();
  }

  async function audit(
    actor: AdminActor,
    action: string,
    subject: {
      userId?: string;
      table?: string;
      id?: string;
      detail?: Record<string, unknown>;
    } = {},
  ): Promise<void> {
    await db
      .insertInto('auditLog')
      .values({
        actorId: actor.admin,
        action,
        subjectUserId: subject.userId ?? null,
        subjectTable: subject.table ?? null,
        subjectId: subject.id ?? null,
        detail: JSON.stringify(subject.detail ?? {}),
        ip: isIP(actor.ip) ? actor.ip : null,
      })
      .execute();
  }

  return {
    async listUsers(
      actor: AdminActor,
      q: {
        email?: string | undefined;
        sort?: UserSort | undefined;
        dir?: 'asc' | 'desc' | undefined;
        limit: number;
        cursor?: string | undefined;
      },
    ) {
      await authorise(actor);
      const sort = q.sort ?? 'joined';
      const dir = q.dir ?? USER_SORTS[sort].dir;
      const key = USER_SORTS[sort];
      let users = db.selectFrom('users').select((eb) => [
        'users.id',
        'users.email',
        'users.name',
        'users.createdAt',
        eb
          .selectFrom('wardrobeItems')
          .select((s) => s.fn.countAll<string>().as('n'))
          .whereRef('wardrobeItems.userId', '=', 'users.id')
          .where('wardrobeItems.deletedAt', 'is', null)
          .as('pieces'),
        eb
          .selectFrom('looks')
          .select((s) => s.fn.countAll<string>().as('n'))
          .whereRef('looks.userId', '=', 'users.id')
          .where('looks.deletedAt', 'is', null)
          .as('looks'),
        eb
          .selectFrom('generationJobs')
          .select((s) => s.fn.countAll<string>().as('n'))
          .whereRef('generationJobs.userId', '=', 'users.id')
          .as('jobs'),
        eb
          .selectFrom('sessions')
          .select((s) => s.fn.max('sessions.updatedAt').as('at'))
          .whereRef('sessions.userId', '=', 'users.id')
          .as('lastActiveAt'),
      ]);
      // Prefix match only; % and _ in her input are literals, not wildcards.
      if (q.email) {
        const prefix = q.email.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`);
        users = users.where(sql<boolean>`lower(users.email::text) like ${`${prefix}%`}`);
      }
      // The counts are subqueries, so sort and page over the rows they make.
      let query = db
        .selectFrom(users.as('u'))
        .selectAll('u')
        .select(sql<string>`${key.cursorText}`.as('sortKey'))
        .orderBy(key.expr, dir)
        .orderBy('u.id', dir)
        .limit(q.limit + 1);
      const after = decodeUserCursor(q.cursor, sort);
      if (after) {
        const cmp = sql.raw(dir === 'asc' ? '>' : '<');
        const value = sql`${after.value}::${sql.raw(key.type)}`;
        query = query.where(sql<boolean>`(${key.expr}, u.id) ${cmp} (${value}, ${after.id}::uuid)`);
      }
      const rows = await query.execute();
      const items = rows.slice(0, q.limit).map(({ sortKey: _, ...row }) => row);
      const last = rows.length > q.limit ? rows[q.limit - 1] : undefined;
      await audit(actor, 'admin.users.list', {
        table: 'users',
        detail: { email: q.email ?? null, sort, dir },
      });
      return {
        items,
        nextCursor: last ? encodeUserCursor(sort, last.sortKey, last.id) : null,
      };
    },

    async userDetail(actor: AdminActor, userId: string) {
      await authorise(actor);
      const user = await db
        .selectFrom('users')
        .innerJoin('profiles', 'profiles.id', 'users.id')
        .select([
          'users.id',
          'users.email',
          'users.name',
          'users.createdAt',
          'profiles.firstName',
          'profiles.lastName',
          'profiles.timezone',
          'profiles.locale',
          'profiles.onboardedAt',
          'profiles.homeCity',
          'profiles.instagramHandle',
          'profiles.budget',
          'profiles.annualSpend',
          'profiles.styleIcons',
        ])
        .where('users.id', '=', userId)
        .executeTakeFirst();
      if (!user) return undefined;
      const [consents, usage, jobs, deletion, role, style, lastActive] = await Promise.all([
        db
          .selectFrom('consents')
          .distinctOn('kind')
          .select(['kind', 'granted', 'createdAt'])
          .where('userId', '=', userId)
          .orderBy('kind')
          .orderBy('createdAt', 'desc')
          .execute(),
        db
          .selectFrom('usageCounters')
          .select(['metric', 'count'])
          .where('userId', '=', userId)
          .where('periodStart', '=', sql<Date>`(now() at time zone 'utc')::date`)
          .orderBy('metric')
          .execute(),
        db
          .selectFrom('generationJobs')
          .select([
            'id',
            'kind',
            'status',
            'error',
            'createdAt',
            'finishedAt',
            sql<number | null>`(extract(epoch from finished_at - started_at) * 1000)::int`.as(
              'durationMs',
            ),
          ])
          .where('userId', '=', userId)
          .orderBy('createdAt', 'desc')
          .limit(JOB_LIMIT)
          .execute(),
        db
          .selectFrom('accountDeletionRequests')
          .select(['status', 'requestedAt'])
          .where('userId', '=', userId)
          .executeTakeFirst(),
        db.selectFrom('adminUsers').select('role').where('userId', '=', userId).executeTakeFirst(),
        db
          .selectFrom('styleProfiles')
          .select(['season', 'undertone', 'contrast', 'bodyType'])
          .where('userId', '=', userId)
          .executeTakeFirst(),
        db
          .selectFrom('sessions')
          .select((s) => s.fn.max('updatedAt').as('at'))
          .where('userId', '=', userId)
          .executeTakeFirst(),
      ]);
      await audit(actor, 'admin.user.read', { userId, table: 'users', id: userId });
      return {
        user,
        consents,
        usage,
        jobs,
        deletion: deletion ?? null,
        role: role?.role ?? null,
        style: style ?? null,
        lastActiveAt: lastActive?.at ?? null,
      };
    },

    // What she filed, made, kept, said and was sent (bounded, newest first); undefined for no user.
    async userRecords(actor: AdminActor, userId: string) {
      await authorise(actor);
      const exists = await db
        .selectFrom('users')
        .select('id')
        .where('id', '=', userId)
        .executeTakeFirst();
      if (!exists) return undefined;
      const records = await collectRecords(db, userId);
      await audit(actor, 'admin.user.records', { userId, table: 'users', id: userId });
      return records;
    },

    // A test push to her phones (Admin › a member): recorded here, sent by the notify tick, which
    // alone holds the push key. Undefined for no user; `phones` is how many can take it now.
    async requestTestPush(actor: AdminActor, userId: string, kind: string) {
      await authorise(actor);
      const exists = await db
        .selectFrom('users')
        .select('id')
        .where('id', '=', userId)
        .executeTakeFirst();
      if (!exists) return undefined;
      const row = await db
        .insertInto('pushTests')
        .values({ userId, kind, requestedBy: actor.admin })
        .returning('id')
        .executeTakeFirstOrThrow();
      const phones = await db
        .selectFrom('pushTokens')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .where('userId', '=', userId)
        .where('revokedAt', 'is', null)
        .executeTakeFirstOrThrow();
      await audit(actor, 'admin.push.test', {
        userId,
        table: 'push_tests',
        id: row.id,
        detail: { kind },
      });
      return { id: row.id, phones: Number(phones.n) };
    },

    // One model call with its prompt and response (cleared after 30 days), read deliberately.
    async generationCall(actor: AdminActor, id: string) {
      await authorise(actor);
      const row = await db
        .selectFrom('generationCalls as c')
        .leftJoin('users as u', 'u.id', 'c.userId')
        .select([
          'c.id',
          'c.userId',
          'u.email',
          'c.feature',
          'c.model',
          'c.status',
          'c.latencyMs',
          'c.costMicros',
          'c.images',
          'c.tokensIn',
          'c.tokensOut',
          'c.jobId',
          'c.detail',
          'c.prompt',
          'c.response',
          'c.createdAt',
        ])
        .where('c.id', '=', id)
        .executeTakeFirst();
      if (!row) return undefined;
      await audit(actor, 'admin.call.read', {
        userId: row.userId ?? undefined,
        table: 'generation_calls',
        id,
      });
      return row;
    },

    // Every rating and note, newest first, across users.
    async feedbackFeed(actor: AdminActor, q: { limit: number; cursor?: string | undefined }) {
      await authorise(actor);
      let query = db
        .selectFrom('feedback as f')
        .leftJoin('users as u', 'u.id', 'f.userId')
        .select([
          'f.id',
          'f.userId',
          'u.email',
          'f.rating',
          'f.note',
          'f.track',
          'f.subjectType',
          'f.subjectId',
          'f.createdAt',
        ])
        .orderBy(sql`date_trunc('milliseconds', f.created_at)`, 'desc')
        .orderBy('f.id', 'desc')
        .limit(q.limit + 1);
      const after = afterCursor(q.cursor, 'f');
      if (after) query = query.where(after);
      const page = toPage(await query.execute(), q.limit);
      await audit(actor, 'admin.feedback.list', { table: 'feedback' });
      return page;
    },

    // One saved artifact as stored, for the output viewer.
    async artifact(actor: AdminActor, id: string) {
      await authorise(actor);
      const row = await db
        .selectFrom('artifacts as a')
        .innerJoin('users as u', 'u.id', 'a.userId')
        .select([
          'a.id',
          'a.userId',
          'u.email',
          'a.type',
          'a.title',
          'a.subtitle',
          'a.data',
          'a.schemaVersion',
          'a.generationJobId',
          'a.createdAt',
          'a.savedAt',
          'a.deletedAt',
        ])
        .where('a.id', '=', id)
        .executeTakeFirst();
      if (!row) return undefined;
      await audit(actor, 'admin.artifact.read', { userId: row.userId, table: 'artifacts', id });
      return row;
    },

    // Last 24 h of jobs: counts by kind × status, duration percentiles, the commonest errors.
    async health(actor: AdminActor) {
      await authorise(actor);
      const since = sql<Date>`now() - interval '24 hours'`;
      const [counts, durations, errors] = await Promise.all([
        db
          .selectFrom('generationJobs')
          .select((eb) => ['kind', 'status', eb.fn.countAll<string>().as('n')])
          .where('createdAt', '>=', since)
          .groupBy(['kind', 'status'])
          .orderBy('kind')
          .orderBy('status')
          .execute(),
        db
          .selectFrom('generationJobs')
          .select([
            'kind',
            sql<number>`percentile_cont(0.5) within group (order by extract(epoch from finished_at - started_at) * 1000)`.as(
              'p50Ms',
            ),
            sql<number>`percentile_cont(0.95) within group (order by extract(epoch from finished_at - started_at) * 1000)`.as(
              'p95Ms',
            ),
          ])
          .where('createdAt', '>=', since)
          .where('startedAt', 'is not', null)
          .where('finishedAt', 'is not', null)
          .groupBy('kind')
          .orderBy('kind')
          .execute(),
        db
          .selectFrom('generationJobs')
          .select((eb) => ['kind', 'error', eb.fn.countAll<string>().as('n')])
          .where('createdAt', '>=', since)
          .where('error', 'is not', null)
          .groupBy(['kind', 'error'])
          .orderBy(sql`count(*)`, 'desc')
          .limit(10)
          .execute(),
      ]);
      await audit(actor, 'admin.health.read');
      return { counts, durations, errors };
    },

    // Unit economics from the call ledger (never prompts or responses).
    async costs(actor: AdminActor, days: number) {
      await authorise(actor);
      const since = sql<Date>`now() - make_interval(days => ${days})`;
      const [daily, spenders, budget] = await Promise.all([
        db
          .selectFrom('generationCalls')
          .select((eb) => [
            sql<string>`(created_at at time zone 'utc')::date::text`.as('day'),
            'feature',
            'model',
            eb.fn.countAll<string>().as('calls'),
            eb.fn.sum<string>('costMicros').as('costMicros'),
          ])
          .where('createdAt', '>=', since)
          .groupBy([sql`1`, 'feature', 'model'])
          .orderBy(sql`1`, 'desc')
          .orderBy('feature')
          .execute(),
        db
          .selectFrom('generationCalls')
          .innerJoin('users', 'users.id', 'generationCalls.userId')
          .select((eb) => [
            'users.id',
            'users.email',
            eb.fn.countAll<string>().as('calls'),
            eb.fn.sum<string>('generationCalls.costMicros').as('costMicros'),
          ])
          .where('generationCalls.createdAt', '>=', since)
          .groupBy(['users.id', 'users.email'])
          .orderBy(sql`sum(generation_calls.cost_micros)`, 'desc')
          .limit(10)
          .execute(),
        db
          .selectFrom('platformBudget')
          .select(['modelFamily', 'costMicros', 'limitMicros'])
          .where('day', '=', sql<Date>`(now() at time zone 'utc')::date`)
          .orderBy('modelFamily')
          .execute(),
      ]);
      await audit(actor, 'admin.costs.read', { detail: { days } });
      return { daily, spenders, budget };
    },

    // Operating metrics over the last `days` (aggregates only, no one's content).
    async metrics(actor: AdminActor, days: number) {
      await authorise(actor);
      const m = await collectMetrics(db, days);
      await audit(actor, 'admin.metrics.read', { detail: { days } });
      return m;
    },

    // Emails sent and clicks on their links (Admin › Emails); names who clicked, so it is audited.
    async emailEngagement(actor: AdminActor, days: number) {
      await authorise(actor);
      const e = await collectEmailEngagement(db, days);
      await audit(actor, 'admin.emails.read', { detail: { days } });
      return e;
    },

    async flags(actor: AdminActor) {
      await authorise(actor);
      return db
        .selectFrom('featureFlags')
        .select(['key', 'enabled', 'description', 'updatedAt'])
        .orderBy('key')
        .execute();
    },

    // Only seeded keys can change; the previous value goes into the audit row.
    async setFlag(actor: AdminActor, key: string, enabled: boolean) {
      await authorise(actor);
      return db.transaction().execute(async (trx) => {
        const before = await trx
          .selectFrom('featureFlags')
          .select('enabled')
          .where('key', '=', key)
          .forUpdate()
          .executeTakeFirst();
        if (!before) return undefined;
        const row = await trx
          .updateTable('featureFlags')
          .set({ enabled })
          .where('key', '=', key)
          .returning(['key', 'enabled', 'description', 'updatedAt'])
          .executeTakeFirstOrThrow();
        await trx
          .insertInto('auditLog')
          .values({
            actorId: actor.admin,
            action: 'admin.flag.set',
            subjectTable: 'feature_flags',
            subjectId: key,
            detail: JSON.stringify({ from: before.enabled, to: enabled }),
            ip: isIP(actor.ip) ? actor.ip : null,
          })
          .execute();
        return row;
      });
    },

    async auditLog(
      actor: AdminActor,
      q: { limit: number; cursor?: string | undefined; userId?: string | undefined },
    ) {
      await authorise(actor);
      let query = db
        .selectFrom('auditLog as a')
        .leftJoin('users as u', 'u.id', 'a.actorId')
        .select([
          'a.id',
          'a.action',
          'a.actorId',
          'u.email as actorEmail',
          'a.subjectUserId',
          'a.subjectTable',
          'a.subjectId',
          'a.detail',
          sql<string | null>`host(a.ip)`.as('ip'),
          'a.createdAt',
        ])
        .orderBy(sql`date_trunc('milliseconds', a.created_at)`, 'desc')
        .orderBy('a.id', 'desc')
        .limit(q.limit + 1);
      if (q.userId) query = query.where('a.subjectUserId', '=', q.userId);
      const after = afterCursor(q.cursor, 'a');
      if (after) query = query.where(after);
      const page = toPage(await query.execute(), q.limit);
      await audit(actor, 'admin.audit.read', { userId: q.userId });
      return page;
    },
  };
}
