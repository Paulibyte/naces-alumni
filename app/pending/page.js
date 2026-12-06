import Link from 'next/link';
import { AuthHead } from '@/app/components/ui';
import { getSettings } from '@/lib/settings';
import { brandProps } from '@/app/components/Brand';

export default async function PendingPage() {
  const s = await getSettings();
  return (
    <div className="auth">
      <div className="auth-card">
        <AuthHead brand={brandProps(s)} />
        <div className="alert ok">Registration received.</div>
        <p>
          The executives will check your details against the association's records. Once you are verified you can log in with the email
          and password you just chose.
        </p>
        <Link className="btn block" href="/login" style={{ textAlign: 'center' }}>Back to login</Link>
      </div>
    </div>
  );
}
