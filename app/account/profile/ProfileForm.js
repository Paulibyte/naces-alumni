'use client';
import { startTransition, useActionState } from 'react';
import { saveMyProfile } from '@/app/actions/accounts';

export default function ProfileForm({ cfg, values, first }) {
  const [state, dispatch, pending] = useActionState(saveMyProfile, null);
  const v = state?.values || values;
  // keep typed values if there is an error (React would otherwise reset the form)
  const onSubmit = (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => dispatch(fd)); };
  return (
    <form onSubmit={onSubmit} key={state?.at || 'p'}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">Your profile has been saved.</div>}
      <div className="field">
        <label htmlFor="phone">Phone / WhatsApp number</label>
        <input id="phone" name="phone" type="tel" required defaultValue={v.phone} placeholder="080…" autoComplete="tel" />
        <div className="hint">You can also log in with this number.</div>
      </div>
      <div className="field">
        <label htmlFor="email">Email <span className="muted">(optional)</span></label>
        <input id="email" name="email" type="email" defaultValue={v.email} autoComplete="email" />
        <div className="hint">Recommended — you can log in with it too.</div>
      </div>
      {cfg.groups.length > 0 && (
        <div className="field">
          <label htmlFor="alumni_set">{cfg.group_label}</label>
          <select id="alumni_set" name="alumni_set" required defaultValue={v.alumni_set}>
            <option value="">Choose…</option>
            {cfg.groups.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
      )}
      {cfg.dept_mode !== 'hidden' && (
        <div className="field">
          <label htmlFor="department">{cfg.dept_label}{cfg.dept_mode !== 'required' && <span className="muted"> (optional)</span>}</label>
          <input id="department" name="department" type="text" required={cfg.dept_mode === 'required'} defaultValue={v.department} />
        </div>
      )}
      {cfg.idno_mode !== 'hidden' && (
        <div className="field">
          <label htmlFor="matric_no">{cfg.idno_label}{cfg.idno_mode !== 'required' && <span className="muted"> (optional)</span>}</label>
          <input id="matric_no" name="matric_no" type="text" required={cfg.idno_mode === 'required'} defaultValue={v.matric_no} />
        </div>
      )}
      <button className="btn block" disabled={pending}>{pending ? 'Saving…' : first ? 'Save and continue' : 'Save changes'}</button>
    </form>
  );
}
