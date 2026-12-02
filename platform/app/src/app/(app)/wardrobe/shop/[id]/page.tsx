import { ShopProductParams } from '@robes/contracts';
import { notFound } from 'next/navigation';
import { ShopPiece } from '@/components/shop/shop-piece';
import { clientFeatures } from '@/server/flags';

// A Shop piece's page (Shop tab design, 2 Dec), while the Shop is open.
export default async function ShopPiecePage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await clientFeatures()).shop) notFound();
  const parsed = ShopProductParams.safeParse(await params);
  if (!parsed.success) notFound();
  return <ShopPiece id={parsed.data.id} />;
}
