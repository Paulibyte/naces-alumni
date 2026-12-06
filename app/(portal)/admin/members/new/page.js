import Link from 'next/link';
import { headers } from 'next/headers';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { AddMemberForm, ImportForm } from './forms';

export const metadata = { title: 'Add members' };

export default async function AddMembers() {
  await requireUser(['admin']);
  const s = await getSettings();
  const h = await headers();
  const siteUrl = `${h.get('x-forwarded-proto') || 'https'}://${h.get('host')}`;
  const cfg = {
    groups: s.groups, group_label: s.group_label, dept_label: s.dept_label, dept_mode: s.dept_mode,
    idno_label: s.idno_label, idno_mode: s.idno_mode, org_name: s.org_name, siteUrl,
  };
  return (
    <div style={{ maxWidth: 900 }}>
      <div className="small"><Link href="/admin/members?tab=approved">← Members</Link></div>
      <div className="page-head">
        <div>
          <h1>Add members</h1>
          <div className="muted">Create accounts for members yourself — they are approved straight away. A password is generated for each one, shown once for you to send privately. Members choose their own password the first time they log in.</div>
        </div>
      </div>
      <div className="card"><h2>Add one member</h2><AddMemberForm cfg={cfg} /></div>
      <div className="card"><h2>Import many members (CSV)</h2><ImportForm cfg={cfg} /></div>
    </div>
  );
}
