import { notFound } from 'next/navigation';
import { moduleOn } from '@/lib/settings';

export default async function Layout({ children }) {
  if (!(await moduleOn('meetings'))) notFound();
  return children;
}
