import { requireUser } from '@/lib/auth';
import { getSettings, MODULES } from '@/lib/settings';
import Collapsible from '@/app/components/Collapsible';
import { BrandingForm, RegistrationForm, PaymentsForm, ElectionDefaultsForm, ModulesForm } from './forms';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  await requireUser(['admin']);
  const s = await getSettings();
  return (
    <div style={{ maxWidth: 900 }}>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <div className="muted">Make this app your group&apos;s own: name, logo, colours, registration fields, bank details and which features are on. Changes apply immediately.</div>
        </div>
      </div>
      <Collapsible title="Branding — name, logo, colours" defaultOpen><BrandingForm s={s} /></Collapsible>
      <Collapsible title="Members & registration"><RegistrationForm s={s} /></Collapsible>
      <Collapsible title="Payment details"><PaymentsForm s={s} /></Collapsible>
      <Collapsible title="Modules — features on or off"><ModulesForm s={s} modules={MODULES} /></Collapsible>
      <Collapsible title="Elections — standard positions"><ElectionDefaultsForm s={s} /></Collapsible>
    </div>
  );
}
