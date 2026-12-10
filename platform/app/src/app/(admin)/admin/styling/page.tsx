import { admin as copy } from '@robes/copy';
import Link from 'next/link';
import { day } from '@/components/admin/dates';
import { ClaimButton } from '@/components/admin/styling/claim-button';
import { DataTable } from '@/components/admin/table';
import { PageHeader } from '@/components/page-header';
import { requireStylist } from '@/server/session';
import { members } from '@/server/stylist';

// Members a stylist could style, newest first (plan 2026-12-10-stylist-first-looks §5.1).
export default async function Styling() {
  const actor = await requireStylist();
  const list = await members(actor);
  const c = copy.styling.columns;
  return (
    <>
      <PageHeader eyebrow={copy.eyebrow} title={copy.styling.title} />
      <DataTable
        caption={copy.styling.title}
        columns={[c.name, c.pieces, c.looks, c.inspiration, c.model, c.joined, c.set]}
        rows={list.items.map((m) => [
          m.name ?? copy.styling.unnamed,
          m.pieces,
          m.looks,
          m.inspiration,
          copy.styling.model[m.model],
          day(m.signedUpAt, copy.empty),
          !m.set ? (
            <ClaimButton key="c" userId={m.id} name={m.name ?? copy.styling.unnamed} />
          ) : m.set.mine ? (
            <Link
              key="o"
              href={`/admin/styling/sets/${m.set.id}`}
              className="underline underline-offset-4"
            >
              {copy.styling.open}
            </Link>
          ) : (
            copy.styling.heldBy(m.set.holder)
          ),
        ])}
        empty={copy.styling.empty}
      />
    </>
  );
}
