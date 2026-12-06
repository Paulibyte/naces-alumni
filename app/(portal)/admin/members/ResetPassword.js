'use client';
import { useState, useTransition } from 'react';
import { resetMemberPassword } from '@/app/actions/accounts';
import Credentials from '@/app/components/Credentials';

export default function ResetPassword({ memberId, name, orgName, siteUrl }) {
  const [res, setRes] = useState(null);
  const [pending, start] = useTransition();
  if (res?.password) {
    return (
      <div style={{ minWidth: 300 }}>
        <Credentials c={res} orgName={orgName} siteUrl={siteUrl} title="New password"
          note="Shown only now. The member has been signed out and must choose their own password at next login." />
        <button type="button" className="link-btn" onClick={() => setRes(null)} style={{ color: 'var(--muted)', marginLeft: 0 }}>Hide</button>
      </div>
    );
  }
  return (
    <>
      <button type="button" className="btn secondary sm" disabled={pending}
        onClick={() => { if (confirm(`Generate a new password for ${name}? Their current password will stop working.`)) start(async () => setRes(await resetMemberPassword(memberId))); }}>
        {pending ? 'Generating…' : 'Reset password'}
      </button>
      {res?.error && <div className="small" style={{ color: 'var(--red)' }}>{res.error}</div>}
    </>
  );
}
