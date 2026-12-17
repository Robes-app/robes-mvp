import { UNRECORDED } from '@robes/analytics';
import { admin as copy } from '@robes/copy';
import { Eyebrow } from '@robes/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireStaff } from '@/server/session';

export const metadata: Metadata = { title: 'Admin · Robes', robots: { index: false } };

const LINKS = [
  ['/admin', copy.nav.overview],
  ['/admin/users', copy.nav.users],
  ['/admin/metrics', copy.nav.metrics],
  ['/admin/emails', copy.nav.emails],
  ['/admin/costs', copy.nav.costs],
  ['/admin/flags', copy.nav.flags],
  ['/admin/feedback', copy.nav.feedback],
  ['/admin/audit', copy.nav.audit],
  ['/admin/styling', copy.nav.styling],
] as const;
// A stylist reaches the styling workbench and nothing else (CLAUDE.md rule 7).
const STYLIST_LINKS = LINKS.filter(([href]) => href === '/admin/styling');

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { isAdmin } = await requireStaff();
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-8">
      <nav
        aria-label={copy.nav.label}
        className="flex flex-wrap items-center gap-6 border-b border-hairline pb-4"
      >
        <Eyebrow>{copy.eyebrow}</Eyebrow>
        {(isAdmin ? LINKS : STYLIST_LINKS).map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="font-sans text-sm text-ink underline-offset-4 hover:underline"
          >
            {label}
          </Link>
        ))}
      </nav>
      {/* Other people's accounts: a screen recording never holds them. */}
      <main className={`flex flex-col gap-8 ${UNRECORDED}`}>{children}</main>
    </div>
  );
}
