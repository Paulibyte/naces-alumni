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
          <div className="muted">Create accounts for members yourself — they are approved straight away. Email is optional — members without one log in with their name. A password is generated for each one, shown once for you to send privately. At first login members choose their own password and complete their profile.</div>
        </div>
      </div>
      <div className="card"><h2>Add one member</h2><AddMemberForm cfg={cfg} /></div>
      <div className="card"><h2>Import members with their balances (Excel or CSV)</h2><ImportForm cfg={cfg} /></div>
    </div>
  );
}
