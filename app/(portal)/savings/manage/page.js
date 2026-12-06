import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { money, fmtDate } from '@/lib/format';
import { SAVINGS_ROLES, cycleRange } from '@/lib/savings';
import { confirmDeposit, rejectDeposit } from '@/app/actions/savings';
import Collapsible from '@/app/components/Collapsible';
import { CycleForm } from '../forms';

export default async function ManageSavings({ searchParams }) {
  await requireUser(SAVINGS_ROLES);
  const sp = await searchParams;
  const { rows: cycles } = await query(
    `SELECT c.*, (SELECT COUNT(*) FROM savings_members m WHERE m.cycle_id=c.id)::int AS members,
            COALESCE((SELECT SUM(amount) FROM savings_deposits d WHERE d.cycle_id=c.id AND d.status='confirmed'),0) AS saved,
            COALESCE((SELECT SUM(amount) FROM savings_payouts p WHERE p.cycle_id=c.id),0) AS paid_out
       FROM savings_cycles c ORDER BY c.start_month DESC`
  );
  const { rows: pending } = await query(
    `SELECT d.*, u.full_name, c.name AS cycle FROM savings_deposits d JOIN users u ON u.id=d.user_id JOIN savings_cycles c ON c.id=d.cycle_id
      WHERE d.status='pending' ORDER BY d.created_at`
  );
  return (
    <>
      <div className="small"><Link href="/savings">← Savings</Link></div>
      <div className="page-head"><div><h1>Manage savings</h1><div className="muted">Open cycles, confirm members&apos; savings payments, and pay everyone out at the end.</div></div></div>
      {sp?.error && <div className="alert error">{sp.error}</div>}

      <div className="card">
        <h2>Savings payments to confirm ({pending.length})</h2>
        {pending.length === 0 ? <div className="empty">Nothing waiting.</div> : pending.map((d) => (
          <div key={d.id} className="doc-row">
            <a href={`/api/files/${d.slip_path}`} target="_blank" className="small">{d.slip_path?.endsWith('.pdf') ? 'PDF slip' : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/files/${d.slip_path}`} alt="slip" className="slip-thumb" />
            )}</a>
            <div style={{ flex: 1, minWidth: 200 }}>
              <b>{d.full_name}</b> — {money(d.amount)}
              <div className="small muted">{d.cycle} · paid {fmtDate(d.paid_on)}{d.reference ? ` · Ref ${d.reference}` : ''}</div>
            </div>
            <form className="row-actions">
              <input type="hidden" name="id" value={d.id} />
              <input name="review_note" type="text" placeholder="Reason (to reject)" style={{ width: 170 }} />
              <button className="btn sm" formAction={confirmDeposit}>Confirm</button>
              <button className="btn danger sm" formAction={rejectDeposit}>Reject</button>
            </form>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Cycles</h2>
        {cycles.length === 0 ? <div className="empty">No cycles yet.</div> : (
          <table>
            <thead><tr><th>Cycle</th><th>Members</th><th className="num">Saved</th><th>Status</th></tr></thead>
            <tbody>
              {cycles.map((c) => (
                <tr key={c.id}>
                  <td><Link href={`/savings/manage/${c.id}`}><b>{c.name}</b></Link><div className="small muted">{cycleRange(c)} · payout {fmtDate(c.payout_date)}</div></td>
                  <td>{c.members}</td>
                  <td className="num">{money(c.saved)}{c.paid_out > 0 && <div className="small muted">paid out {money(c.paid_out)}</div>}</td>
                  <td>{c.status === 'paid_out' ? <span className="badge b-neutral">Paid out</span> : <span className="badge b-confirmed">Open</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Collapsible title="Open a new savings cycle" defaultOpen={cycles.length === 0}><CycleForm /></Collapsible>
    </>
  );
}
