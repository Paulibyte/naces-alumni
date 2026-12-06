'use client';
import { useActionState } from 'react';
import { changeMyPassword } from '@/app/actions/accounts';

export default function ChangePasswordForm({ forced }) {
  const [state, action, pending] = useActionState(changeMyPassword, null);
  return (
    <form action={action}>
      {state?.error && <div className="alert error">{state.error}</div>}
      <div className="field">
        <label htmlFor="current">{forced ? 'Password you were given' : 'Current password'}</label>
        <input id="current" name="current" type="password" required autoComplete="current-password" />
      </div>
      <div className="field">
        <label htmlFor="password">New password</label>
        <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
        <div className="hint">At least 8 characters.</div>
      </div>
      <div className="field">
        <label htmlFor="confirm">Type the new password again</label>
        <input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
      </div>
      <button className="btn block" disabled={pending}>{pending ? 'Saving…' : 'Save my new password'}</button>
    </form>
  );
}
