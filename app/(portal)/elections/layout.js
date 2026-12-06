import { notFound } from 'next/navigation';
import { moduleOn } from '@/lib/settings';

// Switched off in Admin → Settings → Modules? Then this whole section is hidden.
export default async function Layout({ children }) {
  if (!(await moduleOn('elections'))) notFound();
  return children;
}
