import Link from 'next/link';

export const DOC_CATEGORIES = {
  constitution: 'Constitution & bye-laws',
  minutes: 'Minutes of meetings',
  financial: 'Financial reports',
  reports: 'Reports & letters',
  forms: 'Forms',
  other: 'Other',
};

export const fileSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function LibraryTabs({ active }) {
  return (
    <div className="row-actions" style={{ marginBottom: 16 }}>
      <Link href="/library" className={`btn sm ${active === 'docs' ? '' : 'secondary'}`}>Documents</Link>
      <Link href="/library/albums" className={`btn sm ${active === 'albums' ? '' : 'secondary'}`}>Photo albums</Link>
    </div>
  );
}
