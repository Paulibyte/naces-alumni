import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { brandProps } from '@/app/components/Brand';
import { AuthHead } from '@/app/components/ui';
import ChangePasswordForm from './ChangePasswordForm';

export const metadata = { title: 'Change password' };

export default async function ChangePassword({ searchParams }) {
  const user = await requireUser(null, { passwordPage: true });
  const sp = await searchParams;
  const s = await getSettings();
  const forced = user.must_change_password;
  return (
    <div className="auth">
      <div className="auth-card">
        <AuthHead brand={brandProps(s)} subtitle={forced ? `Welcome, ${user.full_name.split(' ').slice(-1)[0]}` : 'Change your password'} />
        {forced && sp?.first !== undefined && (
          <div className="alert info">You logged in with a password created for you. Please choose your own password to continue.</div>
        )}
        <ChangePasswordForm forced={forced} />
        {!forced && <p className="small" style={{ textAlign: 'center', marginTop: 14 }}><Link href="/dashboard">← Back to dashboard</Link></p>}
      </div>
    </div>
  );
}
