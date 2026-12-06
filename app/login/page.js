import { getSettings } from '@/lib/settings';
import { brandProps } from '@/app/components/Brand';
import { AuthHead } from '@/app/components/ui';
import LoginForm from './LoginForm';

export const metadata = { title: 'Log in' };

export default async function LoginPage() {
  const s = await getSettings();
  return (
    <div className="auth">
      <div className="auth-card">
        <AuthHead brand={brandProps(s)} subtitle="Members login" />
        <LoginForm helpContact={s.help_contact} />
      </div>
    </div>
  );
}
