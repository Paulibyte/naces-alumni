import { getSettings } from '@/lib/settings';
import { brandProps } from '@/app/components/Brand';
import { AuthHead } from '@/app/components/ui';
import RegisterForm from './RegisterForm';

export const metadata = { title: 'Register' };

export default async function RegisterPage() {
  const s = await getSettings();
  const cfg = {
    groups: s.groups, group_label: s.group_label, dept_label: s.dept_label, dept_mode: s.dept_mode,
    idno_label: s.idno_label, idno_mode: s.idno_mode, name_hint: s.name_hint,
  };
  return (
    <div className="auth">
      <div className="auth-card wide">
        <AuthHead brand={brandProps(s)} subtitle="Register — your account will be verified by the executives before you can log in" />
        <RegisterForm cfg={cfg} />
      </div>
    </div>
  );
}
