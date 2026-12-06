import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { money, fmtDate } from '@/lib/format';
import { TREASURY_ROLES, AUTHORISER_ROLES, getBalance, getWithdrawals, isTreasury, isAuthoriser } from '@/lib/treasury';
import { authoriseWithdrawal, rejectWithdrawal, cancelWithdrawal } from '@/app/actions/treasury';
import Collapsible from '@/app/components/Collapsible';
import { WithdrawalForm, PayForm, IncomeForm, OpeningForm, BankCheckForm } from './forms';

export default async function ManageTreasury({ searchParams }) {
  const user = await requireUser([...new Set([...TREASURY_ROLES, ...AUTHORISER_ROLES])]);
  const sp = await searchParams;
  const treasury = isTreasury(user);
  const authoriser = isAuthoriser(user);
  const [b, pending, approved, closed] = await Promise.all([
    getBalance(), getWithdrawals({ statuses: ['pending'] }), getWithdrawals({ statuses: ['approved'] }), getWithdrawals({ statuses: ['rejected', 'cancelled'], limit: 20 }),
  ]);
  const { rows: incomes } = await query(`SELECT t.*, u.full_name FROM treasury_entries t LEFT JOIN users u ON u.id=t.requested_by WHERE kind='income' ORDER BY entry_date DESC LIMIT 20`);
  const { rows: checks } = await query(`SELECT b.*, u.full_name FROM bank_checks b LEFT JOIN users u ON u.id=b.recorded_by ORDER BY as_of DESC, id DESC LIMIT 12`);

  return (
    <>
      <div className="small"><Link href="/treasury">← Association account</Link></div>
      <div className="page-head">
        <div><h1>Manage association account</h1><div className="muted">Withdrawals need a request (Treasurer / Fin Sec) and a separate authorisation (President / Administrator).</div></div>
      </div>
      {sp?.error && <div className="alert error">{sp.error}</div>}
      <div className="grid g3" style={{ marginBottom: 16 }}>
        <div className="stat good"><div className="label">Balance</div><div className="value">{money(b.balance)}</div></div>
        <div className="stat"><div className="label">Association funds</div><div className="value">{money(b.associationFunds)}</div></div>
        <div className="stat wait"><div className="label">Members&apos; savings (protected)</div><div className="value">{money(b.savingsHeld)}</div></div>
      </div>

      <div className="card">
        <h2>Waiting for authorisation ({pending.length})</h2>
        {pending.length === 0 ? <div className="empty">Nothing waiting.</div> : pending.map((w) => (
          <div key={w.id} className="doc-row">
            <div style={{ flex: 1, minWidth: 220 }}>
              <b>{money(w.amount)}</b> — {w.purpose}
              <div className="small muted">To {w.payee} · requested by {w.requester} · {fmtDate(w.created_at)}</div>
            </div>
            <form className="row-actions">
              <input type="hidden" name="id" value={w.id} />
              {authoriser && w.requested_by !== user.id && (
                <>
                  <input name="auth_note" type="text" placeholder="Note (required to reject)" style={{ width: 190 }} />
                  <button className="btn sm" formAction={authoriseWithdrawal}>Authorise</button>
                  <button className="btn danger sm" formAction={rejectWithdrawal}>Reject</button>
                </>
              )}
              {authoriser && w.requested_by === user.id && <span className="small muted">Needs a different authoriser</span>}
              {!authoriser && <span className="small muted">Awaiting President / Administrator</span>}
              {(w.requested_by === user.id || treasury) && <button className="link-btn" formAction={cancelWithdrawal}>Cancel</button>}
            </form>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Authorised — to be paid ({approved.length})</h2>
        {approved.length === 0 ? <div className="empty">Nothing to pay.</div> : approved.map((w) => (
          <div key={w.id} className="doc-row" style={{ display: 'block' }}>
            <div><b>{money(w.amount)}</b> — {w.purpose}</div>
            <div className="small muted" style={{ marginBottom: 6 }}>To {w.payee} · requested by {w.requester} · authorised by {w.authoriser} {fmtDate(w.authorised_at)}{w.auth_note ? ` (“${w.auth_note}”)` : ''}</div>
            {treasury ? <PayForm id={w.id} /> : <span className="small muted">The Treasurer / Fin Sec marks it paid after the transfer.</span>}
          </div>
        ))}
      </div>

      {treasury && (
        <>
          <Collapsible title="Request a withdrawal" defaultOpen={false}><WithdrawalForm /></Collapsible>
          <Collapsible title="Check against bank statement" defaultOpen={checks.length === 0}>
            <BankCheckForm />
            {checks.length > 0 && (
              <table style={{ marginTop: 14 }}>
                <thead><tr><th>Statement date</th><th className="num">Bank</th><th className="num">App</th><th>Note</th><th></th></tr></thead>
                <tbody>
                  {checks.map((c) => (
                    <tr key={c.id}>
                      <td className="small">{fmtDate(c.as_of)}<div className="muted">by {c.full_name}</div></td>
                      <td className="num">{money(c.bank_balance)}</td><td className="num">{money(c.app_balance)}</td>
                      <td className="small">{c.note}</td>
                      <td>{c.statement_path && <a className="small" href={`/api/files/${c.statement_path}`} target="_blank">Statement</a>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Collapsible>
          <Collapsible title="Record other income" defaultOpen={false}>
            <IncomeForm />
            {incomes.length > 0 && (
              <table style={{ marginTop: 14 }}><tbody>
                {incomes.map((i) => <tr key={i.id}><td className="small">{fmtDate(i.entry_date)}</td><td>{i.purpose}</td><td className="num">{money(i.amount)}</td><td className="small muted">{i.full_name}</td></tr>)}
              </tbody></table>
            )}
          </Collapsible>
          <Collapsible title={`Opening balance${b.opening ? `: ${money(b.opening)}` : ' (not set)'}`} defaultOpen={!b.opening}>
            <OpeningForm current={b.opening} date={b.opening_date} />
          </Collapsible>
        </>
      )}

      {closed.length > 0 && (
        <div className="card">
          <h2>Rejected / cancelled</h2>
          <table><tbody>
            {closed.map((w) => (
              <tr key={w.id}><td>{w.purpose}<div className="small muted">{w.status === 'rejected' ? `Rejected by ${w.authoriser}${w.auth_note ? `: ${w.auth_note}` : ''}` : 'Cancelled'}</div></td><td className="num">{money(w.amount)}</td></tr>
            ))}
          </tbody></table>
        </div>
      )}
    </>
  );
}
