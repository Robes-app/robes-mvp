import { notFound } from 'next/navigation';
import { Shop } from '@/components/shop/shop';
import { clientFeatures } from '@/server/flags';

export default async function ShopPage() {
  if (!(await clientFeatures()).shop) notFound();
  return <Shop />;
}
