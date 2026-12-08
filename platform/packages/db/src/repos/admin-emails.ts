import { sql } from 'kysely';
import type { Db } from '../client';

const RECENT = 50;
const n = (v: string | number | bigint | null | undefined): number => Number(v ?? 0);

export interface EmailKindStats {
  kind: string;
  sent: number;
  // People who clicked any link in it, and every click.
  clickers: number;
  clicks: number;
}
export interface EmailLinkStats {
  kind: string;
  link: string;
  people: number;
  clicks: number;
}
export interface EmailClickRow {
  userId: string;
  email: string;
  kind: string;
  link: string;
  at: Date;
}

// Emails sent and the clicks on their links over the last `days` (Admin › Emails).
export async function collectEmailEngagement(db: Db, days: number) {
  const since = sql<Date>`now() - make_interval(days => ${days})`;
  const [sent, clicked, links, recent] = await Promise.all([
    db
      .selectFrom('notifications')
      .select((eb) => ['kind', eb.fn.countAll<string>().as('n')])
      .where('channel', '=', 'email')
      .where('status', '=', 'sent')
      .where('sentAt', '>=', since)
      .groupBy('kind')
      .execute(),
    db
      .selectFrom('emailClicks')
      .select([
        'kind',
        sql<string>`count(distinct user_id)`.as('people'),
        sql<string>`count(*)`.as('clicks'),
      ])
      .where('createdAt', '>=', since)
      .groupBy('kind')
      .execute(),
    db
      .selectFrom('emailClicks')
      .select([
        'kind',
        'link',
        sql<string>`count(distinct user_id)`.as('people'),
        sql<string>`count(*)`.as('clicks'),
      ])
      .where('createdAt', '>=', since)
      .groupBy(['kind', 'link'])
      .orderBy('kind')
      .orderBy('link')
      .execute(),
    db
      .selectFrom('emailClicks as c')
      .innerJoin('users as u', 'u.id', 'c.userId')
      .select(['c.userId', 'u.email', 'c.kind', 'c.link', 'c.createdAt'])
      .where('c.createdAt', '>=', since)
      .orderBy('c.createdAt', 'desc')
      .limit(RECENT)
      .execute(),
  ]);
  const byKind = new Map(clicked.map((r) => [r.kind, r]));
  const kinds = [...new Set([...sent.map((r) => r.kind), ...clicked.map((r) => r.kind)])];
  const sentBy = new Map(sent.map((r) => [r.kind, n(r.n)]));
  return {
    kinds: kinds
      .map(
        (kind): EmailKindStats => ({
          kind,
          sent: sentBy.get(kind) ?? 0,
          clickers: n(byKind.get(kind)?.people),
          clicks: n(byKind.get(kind)?.clicks),
        }),
      )
      .sort((a, b) => b.sent - a.sent || a.kind.localeCompare(b.kind)),
    links: links.map(
      (r): EmailLinkStats => ({
        kind: r.kind,
        link: r.link,
        people: n(r.people),
        clicks: n(r.clicks),
      }),
    ),
    recent: recent.map(
      (r): EmailClickRow => ({
        userId: r.userId,
        email: String(r.email),
        kind: r.kind,
        link: r.link,
        at: r.createdAt,
      }),
    ),
  };
}
