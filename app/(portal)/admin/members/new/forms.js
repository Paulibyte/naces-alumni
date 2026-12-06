'use client';
import { startTransition, useActionState, useEffect, useRef } from 'react';
import { addMember, importMembers } from '@/app/actions/accounts';
import Credentials from '@/app/components/Credentials';

export function AddMemberForm({ cfg }) {
  const [state, dispatch, pending] = useActionState(addMember, null);
  const ref = useRef(null);
  useEffect(() => { if (state?.created) ref.current?.reset(); }, [state]);
  const v = state?.values || {};
  // submit without the browser's automatic reset so typed details survive an error
  const onSubmit = (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => dispatch(fd)); };
  return (
    <>
      {state?.created && <Credentials c={state.created} orgName={cfg.org_name} siteUrl={cfg.siteUrl} />}
      <form onSubmit={onSubmit} ref={ref} key={state?.created?.id || 'f'}>
        {state?.error && <div className="alert error">{state.error}</div>}
        <div className="grid g2" style={{ gap: 12 }}>
          <div className="field"><label htmlFor="full_name">Full name</label><input id="full_name" name="full_name" type="text" required defaultValue={v.full_name} /></div>
          <div className="field"><label htmlFor="email">Email (they log in with it)</label><input id="email" name="email" type="email" required defaultValue={v.email} /></div>
        </div>
        <div className="grid g2" style={{ gap: 12 }}>
          <div className="field"><label htmlFor="phone">Phone / WhatsApp</label><input id="phone" name="phone" type="tel" defaultValue={v.phone} placeholder="080…" /></div>
          {cfg.groups.length > 0 && (
            <div className="field"><label htmlFor="group">{cfg.group_label}</label>
              <select id="group" name="group" defaultValue={v.group || ''}><option value="">—</option>{cfg.groups.map((g) => <option key={g} value={g}>{g}</option>)}</select></div>
          )}
        </div>
        <div className="grid g2" style={{ gap: 12 }}>
          {cfg.dept_mode !== 'hidden' && <div className="field"><label htmlFor="department">{cfg.dept_label}</label><input id="department" name="department" type="text" defaultValue={v.department} /></div>}
          {cfg.idno_mode !== 'hidden' && <div className="field"><label htmlFor="idno">{cfg.idno_label}</label><input id="idno" name="idno" type="text" defaultValue={v.idno} /></div>}
        </div>
        <button className="btn" disabled={pending}>{pending ? 'Creating…' : 'Create account & generate password'}</button>
      </form>
    </>
  );
}

function downloadCsv(rows, siteUrl) {
  const esc = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const lines = [['Name', 'Email', 'Phone', 'Password', 'Website'].map(esc).join(',')]
    .concat(rows.map((r) => [r.name, r.email, r.phone, r.password, siteUrl].map(esc).join(',')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `member-logins-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function ImportForm({ cfg }) {
  const [state, action, pending] = useActionState(importMembers, null);
  const res = state?.imported;
  const cols = ['Name', 'Email', 'Phone', cfg.groups.length ? cfg.group_label : null, cfg.dept_mode !== 'hidden' ? cfg.dept_label : null, cfg.idno_mode !== 'hidden' ? cfg.idno_label : null].filter(Boolean);
  return (
    <>
      <p className="small">Make a spreadsheet with a header row, save it as <b>CSV</b> (Excel: File → Save As → CSV), then upload it. Columns: <b>{cols.join(', ')}</b>. Only Name and Email are required.
        {cfg.groups.length > 0 && <> The {cfg.group_label.toLowerCase()} must match one of: {cfg.groups.join(', ')}.</>}</p>
      <form action={action}>
        {state?.error && <div className="alert error">{state.error}</div>}
        <div className="field"><label htmlFor="csv_file">CSV file</label><input id="csv_file" name="csv_file" type="file" accept=".csv,text/csv,text/plain" /></div>
        <div className="field">
          <label htmlFor="csv_text">…or paste the list here</label>
          <textarea id="csv_text" name="csv_text" style={{ minHeight: 110, fontFamily: 'monospace', fontSize: '0.85rem' }}
            placeholder={`${cols.join(', ')}\nOkafor Chidi, chidi@example.com, 08031234567${cfg.groups[0] ? `, ${cfg.groups[0]}` : ''}`} />
        </div>
        <button className="btn" disabled={pending}>{pending ? 'Importing…' : 'Import members'}</button>
      </form>
      {res && (
        <div style={{ marginTop: 16 }}>
          <div className={`alert ${res.created.length ? 'ok' : 'info'}`}>
            {res.created.length} account{res.created.length === 1 ? '' : 's'} created{res.skipped.length ? `, ${res.skipped.length} skipped` : ''}.
          </div>
          {res.created.length > 0 && (
            <div className="cred-box">
              <b>Download the logins now</b> — the passwords are shown only once.
              <div className="row-actions" style={{ margin: '10px 0' }}>
                <button type="button" className="btn sm" onClick={() => downloadCsv(res.created, cfg.siteUrl)}>Download logins (CSV)</button>
              </div>
              <div className="table-wrap"><table className="cred-table"><thead><tr><th>Name</th><th>Email</th><th>Password</th></tr></thead><tbody>
                {res.created.map((c) => <tr key={c.email}><td>{c.name}</td><td>{c.email}</td><td><code className="cred-pass">{c.password}</code></td></tr>)}
              </tbody></table></div>
            </div>
          )}
          {res.skipped.length > 0 && (
            <div className="card" style={{ marginTop: 10 }}>
              <h3>Skipped</h3>
              <table><tbody>{res.skipped.map((s) => <tr key={s.line}><td className="small muted">Line {s.line}</td><td>{s.name}</td><td className="small">{s.reason}</td></tr>)}</tbody></table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
