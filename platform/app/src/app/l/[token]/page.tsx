import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { followClick } from '@/server/email-clicks';

export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }> };

// A link in one of Robes' emails: counts the click, then sends her on to the page it names.
export default async function EmailLink({ params }: Props) {
  const { token } = await params;
  const url = await followClick(decodeURIComponent(token));
  if (!url) notFound();
  redirect(url);
}
