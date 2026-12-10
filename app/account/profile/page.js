import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { brandProps } from '@/app/components/Brand';
import { AuthHead } from '@/app/components/ui';
import ProfileForm from './ProfileForm';

export const metadata = { title: 'My profile' };

export default async function Profile({ searchParams }) {
  const sp = await searchParams;
  const user = await requireUser(null, { profilePage: true });
  const s = await getSettings();
  const first = !user.profile_completed_at;
  const cfg = {
    groups: s.groups, group_label: s.group_label, dept_label: s.dept_label, dept_mode: s.dept_mode,
    idno_label: s.idno_label, idno_mode: s.idno_mode,
  };
  const values = {
    email: user.email || '', phone: user.phone || '', alumni_set: user.alumni_set || '',
    department: user.department || '', matric_no: user.matric_no || '',
  };
  return (
    <div className="auth">
      <div className="auth-card" style={{ maxWidth: 480 }}>
        <AuthHead brand={brandProps(s)} subtitle={first ? 'Complete your profile' : 'My details'} />
        {sp?.password === 'changed' && <div className="alert ok">Your new password is saved.</div>}
        {first && (
          <div className="alert info">
            Welcome, <b>{user.full_name}</b>. The executives added you from the association’s member list.
            Please confirm your details so they can reach you{s.groups.length ? ` and know your ${s.group_label.toLowerCase()}` : ''}.
          </div>
        )}
        <div className="field">
          <label>Full name</label>
          <div className="readonly-field">{user.full_name}</div>
          <div className="hint">You can log in with this name. If it is spelt wrongly, ask the Administrator to correct it.</div>
        </div>
        <ProfileForm cfg={cfg} values={values} first={first} />
        {!first && <p className="small" style={{ textAlign: 'center', marginTop: 14 }}><Link href="/dashboard">← Back to dashboard</Link> · <Link href="/account/password">Change password</Link>{s.modules.directory && <> · <Link href="/members/edit">Photo &amp; biography</Link></>}</p>}
      </div>
    </div>
  );
}
