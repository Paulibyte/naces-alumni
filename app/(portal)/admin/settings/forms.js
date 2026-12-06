'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { saveBranding, saveRegistration, savePayments, saveElectionDefaults, saveModules } from '@/app/actions/settings';

// Submits without the browser's automatic form reset, so nothing typed is lost when there's an error.
function useSettingsAction(fn) {
  const [state, dispatch, pending] = useActionState(fn, null);
  const onSubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  };
  return [state, onSubmit, pending];
}

function Msg({ state }) {
  if (!state) return null;
  return (
    <>
      {state.error && <div className="alert error">{state.error}</div>}
      {state.ok && <div className="alert ok">{state.ok}</div>}
      {state.warn && <div className="alert info">{state.warn}</div>}
    </>
  );
}

export function BrandingForm({ s }) {
  const [state, onSubmit, pending] = useSettingsAction(saveBranding);
  const [primary, setPrimary] = useState(s.primary_color);
  const [accent, setAccent] = useState(s.accent_color);
  const [short, setShort] = useState(s.short_name);
  const logoInput = useRef(null);
  useEffect(() => { if (state?.ok && logoInput.current) logoInput.current.value = ''; }, [state]);
  return (
    <form onSubmit={onSubmit}>
      <Msg state={state} />
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="org_name">Name of the group</label><input id="org_name" name="org_name" type="text" required defaultValue={s.org_name} placeholder="e.g. Unity Old Students Association" /></div>
        <div className="field"><label htmlFor="short_name">Short name (badge, max 6 letters)</label><input id="short_name" name="short_name" type="text" required maxLength={6} value={short} onChange={(e) => setShort(e.target.value.toUpperCase())} /></div>
      </div>
      <div className="field"><label htmlFor="tagline">Tagline (under the name)</label><input id="tagline" name="tagline" type="text" maxLength={90} defaultValue={s.tagline} placeholder="e.g. Class of 2010 · Owerri" /></div>
      <div className="field">
        <label htmlFor="logo">Logo</label>
        {s.logo_path && (
          <div className="row-actions" style={{ marginBottom: 6 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/brand/logo?v=${encodeURIComponent(s.logo_path)}`} alt="Current logo" className="brand-logo" style={{ width: 56, height: 56, border: '1px solid var(--line)' }} />
            <label style={{ fontWeight: 400 }}><input type="checkbox" name="remove_logo" /> Remove logo (use the short-name badge)</label>
          </div>
        )}
        <input id="logo" ref={logoInput} name="logo" type="file" accept="image/png,image/jpeg,image/webp" />
        <div className="hint">A square PNG with a transparent background looks best. Also used as the browser tab icon.</div>
      </div>
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="primary_color">Main colour (menu, buttons)</label><input id="primary_color" name="primary_color" type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} style={{ height: 42, padding: 2 }} /></div>
        <div className="field"><label htmlFor="accent_color">Accent colour (badges, highlights)</label><input id="accent_color" name="accent_color" type="color" value={accent} onChange={(e) => setAccent(e.target.value)} style={{ height: 42, padding: 2 }} /></div>
      </div>
      <div className="field">
        <label>Preview</label>
        <div className="theme-preview">
          <div style={{ background: primary, color: '#fff', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ background: accent, borderRadius: '50%', width: 30, height: 30, display: 'grid', placeItems: 'center', fontSize: 9, fontWeight: 800 }}>{short}</span>Menu
          </div>
          <div style={{ flex: 1, background: '#fff' }}>
            <span style={{ background: primary, color: '#fff', padding: '5px 10px', borderRadius: 6, fontWeight: 600 }}>Button</span>{' '}
            <span style={{ background: accent, color: '#fff', padding: '1px 8px', borderRadius: 20, fontSize: 12 }}>3</span>
          </div>
        </div>
      </div>
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Save branding'}</button>
    </form>
  );
}

export function RegistrationForm({ s }) {
  const [state, onSubmit, pending] = useSettingsAction(saveRegistration);
  const Mode = ({ name, value }) => (
    <select name={name} defaultValue={value}>
      <option value="required">Required</option><option value="optional">Optional</option><option value="hidden">Don&apos;t ask</option>
    </select>
  );
  return (
    <form onSubmit={onSubmit}>
      <Msg state={state} />
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="group_label">What are member groups called?</label><input id="group_label" name="group_label" type="text" defaultValue={s.group_label} placeholder="e.g. Set, Class, Chapter, Branch" /></div>
        <div className="field"><label htmlFor="name_hint">Hint in the name box (optional)</label><input id="name_hint" name="name_hint" type="text" defaultValue={s.name_hint} placeholder="e.g. Surname first" /></div>
      </div>
      <div className="field">
        <label htmlFor="groups">Groups members choose from (one per line)</label>
        <textarea id="groups" name="groups" defaultValue={s.groups.join('\n')} style={{ minHeight: 110 }} placeholder={'e.g.\nClass of 2005\nClass of 2008'} />
        <div className="hint">Leave empty if members don&apos;t belong to groups. To rename a group for members already in it, write <code>Old name =&gt; New name</code>.</div>
      </div>
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label>Second field</label><div className="row-actions"><input name="dept_label" type="text" defaultValue={s.dept_label} style={{ flex: 1 }} /><Mode name="dept_mode" value={s.dept_mode} /></div><div className="hint">e.g. Department, Course, Town</div></div>
        <div className="field"><label>ID number field</label><div className="row-actions"><input name="idno_label" type="text" defaultValue={s.idno_label} style={{ flex: 1 }} /><Mode name="idno_mode" value={s.idno_mode} /></div><div className="hint">e.g. Matric number, Membership number</div></div>
      </div>
      <div className="field"><label htmlFor="help_contact">Help contact on the login page (optional)</label><input id="help_contact" name="help_contact" type="text" defaultValue={s.help_contact} placeholder="e.g. WhatsApp the Secretary on 0803 000 0000" /></div>
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Save registration settings'}</button>
    </form>
  );
}

export function PaymentsForm({ s }) {
  const [state, onSubmit, pending] = useSettingsAction(savePayments);
  return (
    <form onSubmit={onSubmit}>
      <Msg state={state} />
      <div className="grid g3" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="bank_name">Bank</label><input id="bank_name" name="bank_name" type="text" defaultValue={s.bank_name} /></div>
        <div className="field"><label htmlFor="account_name">Account name</label><input id="account_name" name="account_name" type="text" defaultValue={s.account_name} /></div>
        <div className="field"><label htmlFor="account_number">Account number</label><input id="account_number" name="account_number" type="text" inputMode="numeric" defaultValue={s.account_number} /></div>
      </div>
      <div className="field" style={{ maxWidth: 260 }}><label htmlFor="order_prefix">Shop order number prefix</label><input id="order_prefix" name="order_prefix" type="text" maxLength={8} defaultValue={s.order_prefix} /><div className="hint">Orders are numbered {s.order_prefix}-00001, …</div></div>
      <p className="small muted">Shown to members on the payment, savings and shop pages.</p>
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Save payment details'}</button>
    </form>
  );
}

export function ElectionDefaultsForm({ s }) {
  const [state, onSubmit, pending] = useSettingsAction(saveElectionDefaults);
  return (
    <form onSubmit={onSubmit}>
      <Msg state={state} />
      <div className="field">
        <label htmlFor="positions">Standard executive positions (one per line)</label>
        <textarea id="positions" name="positions" defaultValue={s.positions.join('\n')} style={{ minHeight: 150 }} />
        <div className="hint">Added automatically to each new election; the committee can still add or remove positions per election.</div>
      </div>
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Save positions'}</button>
    </form>
  );
}

export function ModulesForm({ s, modules }) {
  const [state, onSubmit, pending] = useSettingsAction(saveModules);
  return (
    <form onSubmit={onSubmit}>
      <Msg state={state} />
      <p className="small muted">Members, verification and dues/levies are always on. Switch off anything this group doesn&apos;t use — it disappears from the menu. Its data is kept, so you can switch it back on later.</p>
      {Object.entries(modules).map(([k, label]) => (
        <label key={k} className="check-row"><input type="checkbox" name={`m_${k}`} defaultChecked={s.modules[k] !== false} /><span className="grow">{label}</span></label>
      ))}
      <button className="btn" disabled={pending} style={{ marginTop: 8 }}>{pending ? 'Saving…' : 'Save modules'}</button>
    </form>
  );
}
