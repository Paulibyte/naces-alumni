import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { money, fmtDate, periodLabel } from '@/lib/format';
import { SAVINGS_ROLES, getCycle, getCycleMembers, cycleRange } from '@/lib/savings';
import { RecordDepositForm, PayoutForm } from '../../forms';

export default async function CycleDetail({ params, searchParams }) {
  await requireUser(SAVINGS_ROLES);
  const sp = await searchParams;
  const c = await getCycle(Number((await params).id));
  if (!c) notFound();
  const members = await getCycleMembers(c);
  const totals = members.reduce((t, m) => ({ saved: t.saved + Number(m.confirmed), arrears: t.arrears + m.pos.arrears, pending: t.pending + Number(m.pending) }), { saved: 0, arrears: 0, pending: 0 });
  const payoutOpen = new Date(Date.now() + 3600e3).toISOString().slice(0, 10) >= c.payout_date;
  const unpaid = members.filter((m) => m.paid_out == null);
  return (
    <>
      <div className="small"><Link href="/savings/manage">← Manage savings</Link></div>
      <div className="page-head">
        <div>
          <h1>{c.name}</h1>
          <div className="muted small">Contributions {cycleRange(c)} · payout {fmtDate(c.payout_date)} · {c.amount_mode === 'fixed' ? `${money(c.fixed_amount)}/month` : `members choose, min ${money(c.min_amount)}/month`}</div>
        </div>
        {c.status === 'paid_out' ? <span className="badge b-neutral">Paid out</span> : <span className="badge b-confirmed">Open</span>}
      </div>
      {sp?.created && <div className="alert ok">Cycle created. Members can now join it from the Savings page.</div>}
      {c.status === 'paid_out' && (
        <div className="alert ok">
          Paid out: {money(members.reduce((s, m) => s + Number(m.paid_out || 0), 0))} to {members.length} member{members.length === 1 ? '' : 's'}
          {members[0]?.paid_out_at ? `, ${fmtDate(members[0].paid_out_at)}` : ''}{members[0]?.payout_ref ? ` (ref ${members[0].payout_ref})` : ''}.
        </div>
      )}
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="stat"><div className="label">Members</div><div className="value">{members.length}</div></div>
        <div className="stat good"><div className="label">Saved (confirmed)</div><div className="value">{money(totals.saved)}</div></div>
        <div className="stat owe"><div className="label">Arrears</div><div className="value">{money(totals.arrears)}</div></div>
        <div className="stat wait"><div className="label">Being checked</div><div className="value">{money(totals.pending)}</div></div>
      </div>

      <div className="card">
        <h2>Members</h2>
        {members.length === 0 ? <div className="empty">Nobody has joined yet.</div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Member</th><th className="num">Monthly</th><th className="num">Expected so far</th><th className="num">Saved</th><th className="num">Behind</th><th>Payout</th></tr></thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.user_id}>
                    <td>{m.full_name}<div className="small muted">from {periodLabel(m.start_month)}</div></td>
                    <td className="num">{money(m.monthly_amount)}</td>
                    <td className="num">{money(m.pos.expectedToDate)}</td>
                    <td className="num"><b>{money(m.confirmed)}</b>{m.pending > 0 && <div className="small muted">+{money(m.pending)} pending</div>}</td>
                    <td className="num">{m.pos.arrears > 0 ? <span style={{ color: 'var(--red)' }}>{money(m.pos.arrears)}</span> : '—'}</td>
                    <td>
                      {m.paid_out != null ? <span className="small">{money(m.paid_out)} on {fmtDate(m.paid_out_at)}</span>
                        : payoutOpen && c.status === 'open' ? <PayoutForm cycleId={c.id} userId={m.user_id} label={`Pay ${money(m.confirmed)}`} />
                        : <span className="small muted">On {fmtDate(c.payout_date)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {c.status === 'open' && (
        <div className="card">
          <h2>Payout</h2>
          {!payoutOpen ? (
            <p className="small muted" style={{ margin: 0 }}>Payout opens on {fmtDate(c.payout_date)}. Every member then receives exactly what they saved (confirmed payments).</p>
          ) : unpaid.length > 0 ? (
            <>
              <p className="small">Pay all {unpaid.length} remaining member{unpaid.length === 1 ? '' : 's'} their confirmed savings ({money(unpaid.reduce((s, m) => s + Number(m.confirmed), 0))} in total). Record after the transfers have been made.</p>
              <PayoutForm cycleId={c.id} label="Mark everyone as paid out" />
            </>
          ) : null}
        </div>
      )}

      {c.status === 'open' && members.length > 0 && (
        <div className="card">
          <h2>Record a savings payment received in person</h2>
          <RecordDepositForm cycleId={c.id} members={members} />
        </div>
      )}
    </>
  );
}
