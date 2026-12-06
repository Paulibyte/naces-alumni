import Link from 'next/link';
import { requireUser, ROLE_LABELS } from '@/lib/auth';
import { money, fmtDate, periodLabel } from '@/lib/format';
import { getBalance, getMonthlyFlow, getWithdrawals, getLastBankCheck, countAwaitingAuthorisation, isTreasury, isAuthoriser } from '@/lib/treasury';

export default async function Treasury() {
  const user = await requireUser();
  const [b, flow, paid, check, waiting] = await Promise.all([
    getBalance(), getMonthlyFlow(12), getWithdrawals(), getLastBankCheck(), countAwaitingAuthorisation(),
  ]);
  const diff = check ? Math.round((check.bank_balance - check.app_balance) * 100) / 100 : null;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Association account</h1>
          <div className="muted">Every member can see how much the association holds, what came in, and every withdrawal — its purpose and who authorised it.</div>
        </div>
        {(isTreasury(user) || isAuthoriser(user)) && <Link className="btn secondary" href="/treasury/manage">Manage account{waiting ? ` (${waiting} to authorise)` : ''}</Link>}
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        <div className="stat good"><div className="label">Balance in the account</div><div className="value">{money(b.balance)}</div></div>
        <div className="stat"><div className="label">Association funds</div><div className="value">{money(b.associationFunds)}</div><div className="small muted">Available for association use</div></div>
        <div className="stat wait"><div className="label">Members&apos; savings held</div><div className="value">{money(b.savingsHeld)}</div><div className="small muted">Belongs to savers — not spendable</div></div>
      </div>

      <div className={`alert ${!check ? 'info' : diff === 0 ? 'ok' : 'error'}`}>
        {!check
          ? 'The balance has not yet been checked against a bank statement.'
          : diff === 0
            ? `Checked against the bank statement of ${fmtDate(check.as_of)}: the bank and the app agree (${money(check.bank_balance)}).`
            : `Bank statement of ${fmtDate(check.as_of)} showed ${money(check.bank_balance)}; the app showed ${money(check.app_balance)} — a difference of ${money(Math.abs(diff))}.${check.note ? ` Explanation: ${check.note}` : ' The Treasurer is reconciling this.'}`}
        {check && <span className="small"> (Checked by {check.recorder}.)</span>}
      </div>

      <div className="card">
        <h2>Withdrawals</h2>
        {waiting > 0 && <p className="small muted">{waiting} withdrawal request{waiting === 1 ? ' is' : 's are'} waiting for authorisation.</p>}
        {paid.length === 0 ? <div className="empty">No withdrawals yet.</div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Purpose</th><th className="num">Amount</th><th>Requested by</th><th>Authorised by</th><th>Proof</th></tr></thead>
              <tbody>
                {paid.map((w) => (
                  <tr key={w.id}>
                    <td className="small">{fmtDate(w.paid_at)}</td>
                    <td>{w.purpose}<div className="small muted">Paid to {w.payee}{w.reference ? ` · Ref ${w.reference}` : ''}</div></td>
                    <td className="num"><b>{money(w.amount)}</b></td>
                    <td className="small">{w.requester}</td>
                    <td className="small">{w.authoriser}<div className="muted">{ROLE_LABELS[w.authoriser_role]} · {fmtDate(w.authorised_at)}</div></td>
                    <td>{w.receipt_path && <a className="small" href={`/api/files/${w.receipt_path}`} target="_blank">Receipt</a>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Money in and out by month</h2>
        {flow.length === 0 ? <div className="empty">No transactions yet.</div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Month</th><th className="num">Dues &amp; levies</th><th className="num">Shop</th><th className="num">Savings in</th><th className="num">Other</th><th className="num">Withdrawals</th><th className="num">Savings paid out</th><th className="num">Net</th></tr></thead>
              <tbody>
                {flow.map((f) => (
                  <tr key={f.m}>
                    <td>{periodLabel(f.m)}</td>
                    <td className="num">{money(f.dues)}</td><td className="num">{money(f.shop)}</td><td className="num">{money(f.savings)}</td><td className="num">{money(f.other)}</td>
                    <td className="num">{f.expenses ? `−${money(f.expenses)}` : money(0)}</td><td className="num">{f.payouts ? `−${money(f.payouts)}` : money(0)}</td>
                    <td className="num"><b style={{ color: f.in - f.out < 0 ? 'var(--red)' : 'var(--green)' }}>{money(f.in - f.out)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="small muted" style={{ marginBottom: 0 }}>
          {b.opening > 0 && `Includes an opening balance of ${money(b.opening)} as at ${fmtDate(b.opening_date)}. `}
          Totals to date: {money(b.income)} in, {money(b.out)} out.
        </p>
      </div>
    </>
  );
}
