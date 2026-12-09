'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { addMember, previewImport, commitImport } from '@/app/actions/accounts';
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
          <div className="field"><label htmlFor="email">Email <span className="muted">(optional)</span></label><input id="email" name="email" type="email" defaultValue={v.email} placeholder="Leave blank if they have none" /></div>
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

const naira = (n) => '₦' + Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 });

function downloadCsv(rows, siteUrl) {
  const esc = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const lines = [['Name', 'Log in with', 'Email', 'Phone', 'Password', 'Opening debt', 'Opening credit', 'Website'].map(esc).join(',')]
    .concat(rows.map((r) => [r.name, r.email || r.name, r.email, r.phone, r.password, r.owes || 0, r.credit || 0, siteUrl].map(esc).join(',')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `member-logins-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

const STATUS = {
  new: ['b-approved', 'New'],
  existing: ['b-neutral', 'On portal'],
  duplicate: ['b-pending', 'Duplicate'],
  error: ['b-owing', 'Problem'],
};

export function ImportForm({ cfg }) {
  const [pv, preview, previewing] = useActionState(previewImport, null);
  const [done, commit, committing] = useActionState(commitImport, null);
  const [stage, setStage] = useState('upload'); // upload → review → done
  const [filter, setFilter] = useState('all');
  useEffect(() => { if (pv?.preview) setStage('review'); }, [pv]);
  useEffect(() => { if (done?.imported) setStage('done'); }, [done]);
  const p = pv?.preview;

  const onPreview = (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => preview(fd)); };
  const onCommit = (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => commit(fd)); };

  if (stage === 'done' && done?.imported) return <ImportResult res={done.imported} cfg={cfg} onAgain={() => setStage('upload')} />;

  if (stage === 'review' && p) {
    const counts = p.members.reduce((c, m) => ({ ...c, [m.status]: (c[m.status] || 0) + 1 }), {});
    const usable = p.members.filter((m) => m.status === 'new' || (m.status === 'existing' && !m.hasOpening && (m.total > 0 || m.credit > 0)));
    const owed = usable.reduce((s, m) => s + m.total, 0);
    const credit = usable.reduce((s, m) => s + m.credit, 0);
    const existingOpen = p.members.filter((m) => m.status === 'existing' && !m.hasOpening && (m.total > 0 || m.credit > 0)).length;
    const colTotal = (key) => p.members.filter((m) => m.status !== 'error' && m.status !== 'duplicate')
      .reduce((s, m) => s + (m.amounts.find((a) => a.key === key)?.amount || 0), 0);
    const anyCredit = p.members.some((m) => m.credit > 0);
    const warned = p.members.filter((m) => m.warnings.length).length;
    const shown = p.members.filter((m) => filter === 'all' || (filter === 'warn' ? m.warnings.length : filter === 'owing' ? m.total > 0 : filter === 'error' ? m.status === 'error' || m.status === 'duplicate' : m.status === filter));
    return (
      <form onSubmit={onCommit} className="import-review">
        {done?.error && <div className="alert error">{done.error}</div>}
        <input type="hidden" name="members" value={JSON.stringify(p.members)} />
        <input type="hidden" name="columns" value={JSON.stringify(p.columns)} />
        <input type="hidden" name="file_name" value={p.fileName} />
        <input type="hidden" name="default_group" value={p.defaultGroup} />
        {!p.titleCase && <input type="hidden" name="keep_case" value="on" />}

        <div className="alert info">
          Found <b>{p.members.length}</b> member{p.members.length === 1 ? '' : 's'}{p.fileName ? <> in <b>{p.fileName}</b></> : ''}:{' '}
          {counts.new || 0} new{counts.existing ? `, ${counts.existing} already on the portal` : ''}
          {counts.duplicate ? `, ${counts.duplicate} duplicate` : ''}{counts.error ? `, ${counts.error} with problems` : ''}.
          Nothing has been saved yet — check below, then confirm.
        </div>

        <div className="grid g4" style={{ marginBottom: 14 }}>
          <div className="stat"><div className="label">Members to import</div><div className="value">{usable.length}</div></div>
          <div className="stat"><div className="label">Total owed</div><div className="value">{naira(owed)}</div></div>
          <div className="stat"><div className="label">Owing anything</div><div className="value">{usable.filter((m) => m.total > 0).length}</div></div>
          {anyCredit && <div className="stat"><div className="label">Total credit</div><div className="value">{naira(credit)}</div></div>}
        </div>

        <div className="grid g2" style={{ gap: 12 }}>
          {(p.columns.length > 0 || anyCredit) ? <div className="field">
            <label htmlFor="as_of">Balances are as of</label>
            <input id="as_of" name="as_of" type="date" required defaultValue={p.asOf} max={new Date().toISOString().slice(0, 10)} />
            <div className="small muted">{p.asOf ? 'Read from the sheet’s title — change it if wrong.' : 'The date the sheet’s figures were worked out.'} Debts are dated to this day.</div>
          </div> : <div className="small muted">No amount columns found — members will be created without opening balances.</div>}
          {existingOpen > 0 && (
            <div className="field">
              <label style={{ fontWeight: 400 }}><input type="checkbox" name="include_existing" defaultChecked /> Also record balances for the {existingOpen} member{existingOpen === 1 ? '' : 's'} already on the portal</label>
              <div className="small muted">Only members with no imported balance yet. Their accounts and passwords are not changed.</div>
            </div>
          )}
        </div>

        {p.columns.length > 0 && (
          <>
            <h3>What each amount column is</h3>
            <p className="small muted" style={{ marginTop: 0 }}>Members see this name on their dashboard, so make it clear (e.g. “Dues arrears 2015–2023”, “Building levy”).</p>
            <div className="table-wrap"><table>
              <thead><tr><th>Column in your sheet</th><th>Members will see</th><th>Payment type</th><th className="num">Column total</th></tr></thead>
              <tbody>{p.columns.map((c) => (
                <tr key={c.key}>
                  <td><b>{c.header}</b>{new Set(p.columns.map((x) => x.section)).size > 1 && c.sectionTitle && <div className="small muted">{c.sectionTitle}</div>}</td>
                  <td><input name={`label_${c.key}`} defaultValue={c.header === c.header.toUpperCase() ? c.header.toLowerCase().replace(/(^|\s)([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Ii|Iii|Iv|Vi|Vii)\b/g, (x) => x.toUpperCase()) : c.header} maxLength={120} required /></td>
                  <td><select name={`type_${c.key}`} defaultValue={p.types[0]?.id}>{p.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></td>
                  <td className="num">{naira(colTotal(c.key))}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </>
        )}

        <h3 style={{ marginTop: 18 }}>Members</h3>
        <div className="chips" style={{ marginBottom: 8 }}>
          {[['all', `All ${p.members.length}`], ['new', `New ${counts.new || 0}`], ['existing', `On portal ${counts.existing || 0}`], ['owing', 'Owing'],
            ['warn', `Check ${warned}`], ['error', `Problems ${(counts.error || 0) + (counts.duplicate || 0)}`]]
            .filter(([k]) => !((k === 'existing' && !counts.existing) || (k === 'warn' && !warned) || (k === 'error' && !counts.error && !counts.duplicate)))
            .map(([k, label]) => <button type="button" key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{label}</button>)}
        </div>
        <div className="table-wrap import-table"><table>
          <thead><tr><th>Line</th><th>Name</th><th>Email / phone</th>
            {p.columns.map((c) => <th key={c.key} className="num">{c.header}</th>)}
            {anyCredit && <th className="num">Credit</th>}<th className="num">Owes</th><th></th></tr></thead>
          <tbody>{shown.map((m) => (
            <tr key={m.line} className={m.status === 'error' || m.status === 'duplicate' ? 'row-off' : ''}>
              <td className="small muted">{m.line}</td>
              <td>{m.name}{m.group && <div className="small muted">{m.group}</div>}</td>
              <td className="small">{m.email || <span className="muted">no email</span>}{m.phone && <div>{m.phone}</div>}</td>
              {p.columns.map((c) => { const a = m.amounts.find((x) => x.key === c.key); return <td key={c.key} className="num">{a ? a.amount.toLocaleString('en-NG') : ''}</td>; })}
              {anyCredit && <td className="num">{m.credit ? m.credit.toLocaleString('en-NG') : ''}</td>}
              <td className="num"><b>{m.total ? m.total.toLocaleString('en-NG') : '0'}</b></td>
              <td className="small">
                <span className={`badge ${STATUS[m.status][0]}`}>{STATUS[m.status][1]}</span>
                {m.reason && <div className="muted">{m.reason}{m.existingName && m.existingName !== m.name ? ` (${m.existingName})` : ''}</div>}
                {m.warnings.map((w, i) => <div key={i} style={{ color: '#8a6100' }}>{w}</div>)}
              </td>
            </tr>
          ))}</tbody>
        </table></div>

        <div className="row-actions" style={{ marginTop: 14 }}>
          <button className="btn" disabled={committing || !usable.length}>
            {committing ? 'Importing…' : `Import ${usable.length} member${usable.length === 1 ? '' : 's'} & balances`}
          </button>
          <button type="button" className="btn secondary" onClick={() => setStage('upload')}>Start over</button>
        </div>
      </form>
    );
  }

  return (
    <>
      <p className="small">Upload the association’s list as it is — <b>Excel (.xlsx)</b> or <b>CSV</b>. The portal finds the row with <b>Names</b> and reads the columns beside it:</p>
      <ul className="small" style={{ marginTop: 0 }}>
        <li><b>Amount</b>, debt, dues, levy or arrears columns (e.g. AMOUNT I, AMOUNT II) become what each member owes. A <b>Total</b> column is used to double-check them.</li>
        <li>A <b>Credit</b> column is money a member paid ahead.</li>
        <li>Email, Phone{cfg.groups.length ? `, ${cfg.group_label}` : ''} are used if present — <b>email is optional</b>. Members without email log in with their name.</li>
        <li>Title rows, empty rows and the TOTAL row are ignored. A second list lower down with its own Names header (e.g. members who are up to date) is read too.</li>
      </ul>
      <form onSubmit={onPreview}>
        {pv?.error && <div className="alert error">{pv.error}</div>}
        <div className="field"><label htmlFor="csv_file">Excel or CSV file</label><input id="csv_file" name="csv_file" type="file" accept=".xlsx,.csv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" /></div>
        <div className="field">
          <label htmlFor="csv_text">…or paste the list here</label>
          <textarea id="csv_text" name="csv_text" style={{ minHeight: 110, fontFamily: 'monospace', fontSize: '0.85rem' }}
            placeholder={`Names, Email, Phone, Amount I, Amount II, Total\nOkafor Chidi, , 08031234567, 6000, 1500, 7500`} />
        </div>
        <div className="grid g2" style={{ gap: 12 }}>
          {cfg.groups.length > 0 && (
            <div className="field"><label htmlFor="default_group">{cfg.group_label} for members without one</label>
              <select id="default_group" name="default_group" defaultValue=""><option value="">Leave blank — they choose it when completing their profile</option>{cfg.groups.map((g) => <option key={g} value={g}>{g}</option>)}</select></div>
          )}
          <div className="field"><label style={{ fontWeight: 400, marginTop: 24 }}><input type="checkbox" name="keep_case" /> Keep names exactly as typed (don’t change CAPITALS to Title Case)</label></div>
        </div>
        <button className="btn" disabled={previewing}>{previewing ? 'Reading the file…' : 'Preview import'}</button>
      </form>
    </>
  );
}

function ImportResult({ res, cfg, onAgain }) {
  return (
    <div>
      <div className={`alert ${res.created.length || res.balances ? 'ok' : 'info'}`}>
        {res.created.length} account{res.created.length === 1 ? '' : 's'} created
        {res.existingUpdated ? `, ${res.existingUpdated} existing member${res.existingUpdated === 1 ? '' : 's'} given opening balances` : ''}
        {res.skipped.length ? `, ${res.skipped.length} skipped` : ''}. Balances recorded for {res.balances} member{res.balances === 1 ? '' : 's'}:{' '}
        <b>{naira(res.owed)}</b> owed{res.credit ? <>, <b>{naira(res.credit)}</b> credit</> : ''}.
      </div>
      {res.created.length > 0 && (
        <div className="cred-box">
          <b>Download the logins now</b> — the passwords are shown only once. Members without email log in with their <b>name exactly as listed</b> (any order of names works).
          <div className="row-actions" style={{ margin: '10px 0' }}>
            <button type="button" className="btn sm" onClick={() => downloadCsv(res.created, cfg.siteUrl)}>Download logins (CSV)</button>
          </div>
          <div className="table-wrap"><table className="cred-table"><thead><tr><th>Name</th><th>Logs in with</th><th>Password</th><th className="num">Owes</th></tr></thead><tbody>
            {res.created.map((c) => <tr key={c.name + c.password}><td>{c.name}</td><td className="small">{c.email || 'their name'}</td><td><code className="cred-pass">{c.password}</code></td><td className="num">{naira(c.owes)}</td></tr>)}
          </tbody></table></div>
        </div>
      )}
      {res.skipped.length > 0 && (
        <div className="card" style={{ marginTop: 10 }}>
          <h3>Skipped</h3>
          <table><tbody>{res.skipped.map((s) => <tr key={s.line}><td className="small muted">Line {s.line}</td><td>{s.name}</td><td className="small">{s.reason}</td></tr>)}</tbody></table>
        </div>
      )}
      <button type="button" className="btn secondary" onClick={onAgain}>Import another file</button>
    </div>
  );
}
