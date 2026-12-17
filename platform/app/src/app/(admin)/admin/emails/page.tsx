import { AdminMetricsInput } from '@robes/contracts';
import { admin as copy } from '@robes/copy';
import { Text } from '@robes/ui';
import Link from 'next/link';
import { DataTable } from '@/components/admin/table';
import { PageHeader } from '@/components/page-header';
import { emailEngagement } from '@/server/admin';
import { requireAdmin } from '@/server/session';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const RANGES = [7, 30] as const;
const e = copy.emails;
const pct = (part: number, whole: number): string =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : copy.empty;
const kindName = (kind: string): string => e.kinds[kind] ?? kind;
const linkName = (link: string): string => e.links[link] ?? link;
const when = (d: Date): string => e.at(d.toISOString().slice(0, 16).replace('T', ' '));

// Admin › Emails: what Robes sent, and which links people opened from it.
export default async function AdminEmails({ searchParams }: Props) {
  const actor = await requireAdmin();
  const params = await searchParams;
  const parsed = AdminMetricsInput.safeParse({
    days: typeof params.days === 'string' ? params.days : undefined,
  });
  const days = parsed.success ? parsed.data.days : 7;
  const m = await emailEngagement(actor, days);
  const c = e.columns;
  return (
    <>
      <PageHeader
        eyebrow={copy.eyebrow}
        title={e.title(days)}
        actions={
          <nav aria-label={copy.metrics.range} className="flex gap-4">
            {RANGES.map((d) => (
              <Link
                key={d}
                href={`/admin/emails?days=${d}`}
                aria-current={d === days ? 'page' : undefined}
                className="font-sans text-sm text-ink underline-offset-4 hover:underline aria-[current=page]:underline"
              >
                {copy.metrics.rangeOption(d)}
              </Link>
            ))}
          </nav>
        }
      />
      <Text size="small" tone="muted">
        {e.note}
      </Text>
      <DataTable
        caption={e.byEmail}
        columns={[c.email, c.sent, c.clickers, c.rate, c.clicks]}
        rows={m.kinds.map((k) => [
          kindName(k.kind),
          k.sent,
          k.clickers,
          pct(k.clickers, k.sent),
          k.clicks,
        ])}
        empty={e.none}
      />
      <DataTable
        caption={e.byLink}
        columns={[c.email, c.link, c.people, c.clicks]}
        rows={m.links.map((l) => [kindName(l.kind), linkName(l.link), l.people, l.clicks])}
        empty={e.none}
      />
      <DataTable
        caption={e.recent}
        columns={[c.who, c.email, c.link, c.when]}
        rows={m.recent.map((r) => [
          <Link key="u" href={`/admin/users/${r.userId}`} className="underline underline-offset-4">
            {r.email}
          </Link>,
          kindName(r.kind),
          linkName(r.link),
          when(r.at),
        ])}
        empty={e.none}
      />
    </>
  );
}
