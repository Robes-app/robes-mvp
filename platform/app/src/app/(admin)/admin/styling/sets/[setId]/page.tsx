import { ApiError } from '@robes/api';
import { StylistSetParams } from '@robes/contracts';
import { admin as copy } from '@robes/copy';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StylePanel } from '@/components/admin/styling/style-panel';
import { Workbench } from '@/components/admin/styling/workbench';
import { PageHeader } from '@/components/page-header';
import { requireStylist } from '@/server/session';
import { bench, style } from '@/server/stylist';

type Props = { params: Promise<{ setId: string }> };

// One member's three looks (plan 2026-12-10-stylist-first-looks §5.2): her style above, the
// workbench below.
export default async function StylingSet({ params }: Props) {
  const actor = await requireStylist();
  const parsed = StylistSetParams.safeParse(await params);
  if (!parsed.success) notFound();
  const initial = await bench(actor, parsed.data.setId).catch((err: unknown) => {
    if (err instanceof ApiError && err.code === 'not_found') notFound();
    throw err;
  });
  const herStyle = await style(actor, initial.member.id);
  return (
    <>
      <Link
        href="/admin/styling"
        className="font-sans text-sm text-ink underline underline-offset-4"
      >
        {copy.styling.bench.back}
      </Link>
      <PageHeader
        eyebrow={copy.styling.model[initial.member.model]}
        title={initial.member.name ?? copy.styling.unnamed}
      />
      <StylePanel style={herStyle} />
      <Workbench initial={initial} />
    </>
  );
}
