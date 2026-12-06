import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { money, fmtDate, periodLabel } from '@/lib/format';
import { joinTerms, position, cycleRange, isSavingsManager } from '@/lib/savings';
import { StatusBadge } from '@/app/components/ui';
import { JoinForm, DepositForm } from './forms';
import { getSettings } from '@/lib/settings';

export default async function Savings() {
  const user = await requireUser();
  const cfg = await getSettings();
  const { rows: cycles } = await query(`SELECT * FROM savings_cycles ORDER BY start_month DESC`);
  const { rows: mine } = await query(
    `SELECT sm.*, COALESCE((SELECT SUM(amount) FROM savings_deposits d WHERE d.cycle_id=sm.cycle_id AND d.user_id=sm.user_id AND d.status='confirmed'),0) AS confirmed,
            COALESCE((SELECT SUM(amount) FROM savings_deposits d WHERE d.cycle_id=sm.cycle_id AND d.user_id=sm.user_id AND d.status='pending'),0) AS pending,
            p.amount AS paid_out, p.paid_at AS paid_out_at
       FROM savings_members sm LEFT JOIN savings_payouts p ON p.cycle_id=sm.cycle_id AND p.user_id=sm.user_id WHERE sm.user_id=$1`,
    [user.id]
  );
  const { rows: deposits } = await query(
    `SELECT d.*, c.name FROM savings_deposits d JOIN savings_cycles c ON c.id=d.cycle_id WHERE d.user_id=$1 ORDER BY d.paid_on DESC, d.id DESC`,
    [user.id]
  );
  const myBy = Object.fromEntries(mine.map((m) => [m.cycle_id, m]));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Savings</h1>
          <div className="muted">Save a monthly amount through the association. Everyone in a cycle withdraws together on the payout date.</div>
        </div>
        {isSavingsManager(user) && <Link className="btn secondary" href="/savings/manage">Manage savings</Link>}
      </div>
      {cycles.length === 0 && <div className="card empty">No savings cycle has been opened yet.</div>}
      {cycles.map((c) => {
        const m = myBy[c.id];
        const t = joinTerms(c);
        const pos = m ? position(c, m, m.confirmed) : null;
        return (
          <div key={c.id} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ marginBottom: 2 }}>{c.name}</h2>
                <div className="small muted">
                  Contributions {cycleRange(c)} · payout {fmtDate(c.payout_date)} ·{' '}
                  {c.amount_mode === 'fixed' ? `${money(c.fixed_amount)} a month` : `you choose (min ${money(c.min_amount)} a month)`}
                </div>
                {c.description && <div className="small muted">{c.description}</div>}
              </div>
              {c.status === 'paid_out' ? <span className="badge b-neutral">Paid out</span> : <span className="badge b-confirmed">Open</span>}
            </div>

            {!m && (t.open
              ? <div style={{ marginTop: 12 }}><JoinForm cycle={c} startLabel={periodLabel(t.startMonth)} late={t.late} /></div>
              : <p className="small muted">{t.reason}</p>)}

            {m && (
              <>
                <div className="grid g4" style={{ margin: '14px 0' }}>
                  <div className="stat good"><div className="label">My savings (confirmed)</div><div className="value">{money(pos.confirmed)}</div>{m.pending > 0 && <div className="small muted">+ {money(m.pending)} being checked</div>}</div>
                  <div className={`stat ${pos.arrears > 0 ? 'owe' : ''}`}><div className="label">{m.paid_out != null ? (pos.arrears > 0 ? 'Missed during cycle' : 'Saved every month') : pos.arrears > 0 ? 'Behind by' : 'Up to date'}</div><div className="value">{money(pos.arrears)}</div><div className="small muted">{money(m.monthly_amount)}/month × {pos.dueMonths} month{pos.dueMonths === 1 ? '' : 's'} so far</div></div>
                  <div className="stat"><div className="label">Target at payout</div><div className="value">{money(pos.targetTotal)}</div><div className="small muted">{pos.totalMonths} months from {periodLabel(m.start_month)}</div></div>
                  <div className="stat wait"><div className="label">Payout</div><div className="value" style={{ fontSize: '1.1rem' }}>{m.paid_out != null ? money(m.paid_out) : fmtDate(c.payout_date)}</div><div className="small muted">{m.paid_out != null ? `Paid ${fmtDate(m.paid_out_at)}` : 'Everyone is paid together'}</div></div>
                </div>
                {c.status === 'open' && m.paid_out == null && (
                  <>
                    <h3>Pay into my savings</h3>
                    <p className="small muted">Pay into the association account ({cfg.bank_name}, {cfg.account_number}), then upload the slip.</p>
                    <DepositForm cycleId={c.id} suggested={pos.arrears || m.monthly_amount} />
                  </>
                )}
              </>
            )}
          </div>
        );
      })}

      {deposits.length > 0 && (
        <div className="card">
          <h2>My savings payments</h2>
          <table>
            <tbody>
              {deposits.map((d) => (
                <tr key={d.id}>
                  <td>{fmtDate(d.paid_on)}<div className="small muted">{d.name}{d.recorded_by ? ' · recorded in person' : ''}</div>{d.status === 'rejected' && d.review_note && <div className="small" style={{ color: 'var(--red)' }}>{d.review_note}</div>}</td>
                  <td className="num">{money(d.amount)}</td>
                  <td><StatusBadge status={d.status} /></td>
                  <td>{d.slip_path && <a className="small" href={`/api/files/${d.slip_path}`} target="_blank">Slip</a>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
