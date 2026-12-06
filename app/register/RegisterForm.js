'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import { registerAction } from '@/app/actions/auth';

export default function RegisterForm({ cfg }) {
  const [state, action, pending] = useActionState(registerAction, null);
  const d = state?.data || {};
  return (
    <>
        {state?.error && <div className="alert error">{state.error}</div>}
        <form action={action}>
          <div className="field">
            <label htmlFor="full_name">Full name</label>
            <input id="full_name" name="full_name" type="text" required defaultValue={d.full_name} placeholder={cfg.name_hint || ''} />
          </div>
          <div className="grid g2" style={{ gap: 12 }}>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" required defaultValue={d.email} />
            </div>
            <div className="field">
              <label htmlFor="phone">Phone (WhatsApp)</label>
              <input id="phone" name="phone" type="tel" required defaultValue={d.phone} placeholder="080…" />
            </div>
          </div>
          {cfg.groups.length > 0 && (
            <div className="field">
              <label>Your {cfg.group_label.toLowerCase()}</label>
              <div className="radio-group">
                {cfg.groups.map((g) => (
                  <label key={g}>
                    <input type="radio" name="alumni_set" value={g} required defaultChecked={d.alumni_set === g} /> {g}
                  </label>
                ))}
              </div>
            </div>
          )}
          {(cfg.dept_mode !== 'hidden' || cfg.idno_mode !== 'hidden') && (
            <div className="grid g2" style={{ gap: 12 }}>
              {cfg.dept_mode !== 'hidden' && (
                <div className="field">
                  <label htmlFor="department">{cfg.dept_label}{cfg.dept_mode === 'optional' ? ' (optional)' : ''}</label>
                  <input id="department" name="department" type="text" required={cfg.dept_mode === 'required'} defaultValue={d.department} />
                </div>
              )}
              {cfg.idno_mode !== 'hidden' && (
                <div className="field">
                  <label htmlFor="matric_no">{cfg.idno_label}{cfg.idno_mode === 'optional' ? ' (optional)' : ''}</label>
                  <input id="matric_no" name="matric_no" type="text" required={cfg.idno_mode === 'required'} defaultValue={d.matric_no} />
                  <div className="hint">Helps the executives verify you faster.</div>
                </div>
              )}
            </div>
          )}
          <div className="grid g2" style={{ gap: 12 }}>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
            </div>
            <div className="field">
              <label htmlFor="confirm">Confirm password</label>
              <input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
            </div>
          </div>
          <button className="btn block" disabled={pending}>{pending ? 'Submitting…' : 'Register'}</button>
        </form>
        <p className="small muted" style={{ textAlign: 'center', marginTop: 16 }}>
          Already verified? <Link href="/login">Log in</Link>
        </p>
    </>
  );
}
