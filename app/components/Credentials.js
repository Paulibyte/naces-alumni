'use client';
import { useState } from 'react';

const wa = (phone) => {
  const d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('234')) return d;
  return d.startsWith('0') && d.length === 11 ? '234' + d.slice(1) : d;
};

/** Shows a generated login once, with Copy and WhatsApp buttons. */
export default function Credentials({ c, orgName, siteUrl, title = 'Account ready', note }) {
  const [copied, setCopied] = useState(false);
  const message =
    `Hello ${c.name.split(' ').slice(-1)[0]}, your ${orgName} portal account is ready.\n\n` +
    `Website: ${siteUrl}\n` +
    (c.email ? `Log in with: ${c.email} (or your full name)\n` : `Log in with your name: ${c.name}\n`) +
    `Password: ${c.password}\n\n` +
    `You will be asked to choose your own password and complete your profile when you log in.`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(message); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* ignore */ }
  };
  const num = wa(c.phone);
  return (
    <div className="cred-box">
      <div style={{ fontWeight: 700, marginBottom: 6 }}>{title}: {c.name}</div>
      <table className="cred-table"><tbody>
        <tr><td>Logs in with</td><td><b>{c.email || c.name}</b>{c.email ? <span className="muted"> or their name</span> : <span className="muted"> (their name — no email)</span>}</td></tr>
        <tr><td>Password</td><td><code className="cred-pass">{c.password}</code></td></tr>
      </tbody></table>
      <p className="small muted" style={{ margin: '6px 0 10px' }}>{note || 'Shown only now — it is not stored anywhere readable. Send it to the member privately. They will choose their own password at first login.'}</p>
      <div className="row-actions">
        <button type="button" className="btn sm" onClick={copy}>{copied ? 'Copied ✓' : 'Copy message'}</button>
        <a className="btn secondary sm" target="_blank" rel="noopener noreferrer"
           href={`https://wa.me/${num}?text=${encodeURIComponent(message)}`}>Send on WhatsApp{num ? '' : ' (choose contact)'}</a>
      </div>
    </div>
  );
}
