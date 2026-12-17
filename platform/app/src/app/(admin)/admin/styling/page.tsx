import { admin as copy } from '@robes/copy';
import Link from 'next/link';
import { day } from '@/components/admin/dates';
import { ClaimButton } from '@/components/admin/styling/claim-button';
import { DataTable } from '@/components/admin/table';
import { PageHeader } from '@/components/page-header';
import { requireStylist } from '@/server/session';
import { members, sentSets } from '@/server/stylist';

// Members a stylist could style, newest first (plan 2026-12-10-stylist-first-looks §5.1); then the
// sets sent, each opening the workbench as it was sent (Annie, 11 Dec).
export default async function Styling() {
  const actor = await requireStylist();
  const [list, sent] = await Promise.all([members(actor), sentSets(actor)]);
  const c = copy.styling.columns;
  const s = copy.styling.sent;
  return (
    <>
      <PageHeader eyebrow={copy.eyebrow} title={copy.styling.title} />
      <DataTable
        caption={copy.styling.title}
        columns={[c.email, c.name, c.pieces, c.looks, c.inspiration, c.model, c.joined, c.set]}
        rows={list.items.map((m) => [
          m.email,
          m.name ?? copy.styling.unnamed,
          m.pieces,
          m.looks,
          m.inspiration,
          copy.styling.model[m.model],
          day(m.signedUpAt, copy.empty),
          !m.set ? (
            <ClaimButton key="c" userId={m.id} name={m.name ?? copy.styling.unnamed} />
          ) : (
            // An open set is the team's (Annie, 11 Dec 2026): anyone styling can go in.
            <Link
              key="o"
              href={`/admin/styling/sets/${m.set.id}`}
              className="underline underline-offset-4"
            >
              {m.set.mine ? copy.styling.open : copy.styling.openWith(m.set.holder)}
            </Link>
          ),
        ])}
        empty={copy.styling.empty}
      />
      <div className="mt-10">
        <DataTable
          caption={s.title}
          columns={[
            s.columns.email,
            s.columns.name,
            s.columns.sent,
            s.columns.by,
            s.columns.looks,
            s.columns.saved,
            s.columns.deleted,
            s.columns.open,
          ]}
          rows={sent.items.map((r) => [
            r.member.email,
            r.member.name ?? copy.styling.unnamed,
            day(r.sentAt, copy.empty),
            r.by ?? copy.empty,
            r.looks,
            r.saved,
            r.deleted,
            <Link
              key="o"
              href={`/admin/styling/sets/${r.setId}`}
              className="underline underline-offset-4"
            >
              {s.open}
            </Link>,
          ])}
          empty={s.empty}
        />
      </div>
    </>
  );
}
