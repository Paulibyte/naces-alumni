'use client';
import { useActionState, useEffect, useRef, useState } from 'react';
import { joinCycle, submitDeposit, createCycle, recordDeposit, payOut } from '@/app/actions/savings';

const today = () => new Date().toISOString().slice(0, 10);
function useF(action) {
  const [state, run, pending] = useActionState(action, null);
  const ref = useRef(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  const msg = (state?.error && <div className="alert error">{state.error}</div>) || (typeof state?.ok === 'string' && <div className="alert ok">{state.ok}</div>);
  return { run, pending, ref, msg, state };
}

export function JoinForm({ cycle, startLabel, late }) {
  const f = useF(joinCycle);
  return (
    <form action={f.run} className="row-actions" style={{ alignItems: 'flex-end' }}>
      {f.msg}
      <input type="hidden" name="cycle_id" value={cycle.id} />
      {cycle.amount_mode === 'choose' && (
        <div><label className="small">My monthly amount (min ₦{Number(cycle.min_amount).toLocaleString()})</label>
          <input name="monthly_amount" type="number" min={cycle.min_amount} step="100" required defaultValue={cycle.min_amount} style={{ width: 160 }} /></div>
      )}
      <button className="btn" disabled={f.pending}>{f.pending ? 'Joining…' : 'Join this cycle'}</button>
      <span className="small muted">You&apos;ll owe from {startLabel}{late && cycle.late_join === 'catch_up' ? ' (the months already passed must be caught up)' : ''}.</span>
    </form>
  );
}

export function DepositForm({ cycleId, suggested }) {
  const f = useF(submitDeposit);
  return (
    <form action={f.run} ref={f.ref}>
      {f.msg}
      <input type="hidden" name="cycle_id" value={cycleId} />
      <div className="grid g4" style={{ gap: 10 }}>
        <div className="field"><label className="small">Amount (₦)</label><input name="amount" type="number" min="1" step="0.01" required defaultValue={suggested || ''} /></div>
        <div className="field"><label className="small">Date paid</label><input name="paid_on" type="date" required defaultValue={today()} max={today()} /></div>
        <div className="field"><label className="small">Slip</label><input name="slip" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf" /></div>
        <div className="field"><label className="small">Reference (optional)</label><input name="reference" type="text" /></div>
      </div>
      <button className="btn sm" disabled={f.pending}>{f.pending ? 'Uploading…' : 'Submit savings payment'}</button>
    </form>
  );
}

export function CycleForm() {
  const f = useF(createCycle);
  const v = f.state?.values || {};
  const [mode, setMode] = useState(v.amount_mode || 'fixed');
  return (
    <form action={f.run}>
      {f.msg}
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="c_name">Name</label><input id="c_name" name="name" type="text" required defaultValue={v.name} placeholder="e.g. 2027 Savings" /></div>
        <div className="field"><label htmlFor="c_desc">Short note (optional)</label><input id="c_desc" name="description" type="text" defaultValue={v.description || ''} /></div>
      </div>
      <div className="grid g3" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="c_start">First contribution month</label><input id="c_start" name="start_month" type="month" required defaultValue={v.start_month} /></div>
        <div className="field"><label htmlFor="c_end">Last contribution month</label><input id="c_end" name="end_month" type="month" required defaultValue={v.end_month} /></div>
        <div className="field"><label htmlFor="c_pay">Payout date (everyone withdraws)</label><input id="c_pay" name="payout_date" type="date" required defaultValue={v.payout_date} /></div>
      </div>
      <div className="field">
        <label>Monthly amount</label>
        <div className="radio-group">
          <label><input type="radio" name="amount_mode" value="fixed" checked={mode === 'fixed'} onChange={() => setMode('fixed')} /> Same for everyone</label>
          <label><input type="radio" name="amount_mode" value="choose" checked={mode === 'choose'} onChange={() => setMode('choose')} /> Each member chooses (with a minimum)</label>
        </div>
        {mode === 'fixed'
          ? <input name="fixed_amount" type="number" min="1" step="0.01" required placeholder="Monthly amount (₦)" defaultValue={v.fixed_amount} style={{ marginTop: 8 }} />
          : <input name="min_amount" type="number" min="1" step="0.01" required placeholder="Minimum monthly amount (₦)" defaultValue={v.min_amount} style={{ marginTop: 8 }} />}
      </div>
      <div className="field">
        <label htmlFor="c_late">Members joining after it starts</label>
        <select id="c_late" name="late_join" defaultValue={v.late_join || 'catch_up'}>
          <option value="catch_up">Can join, but must pay the months already passed</option>
          <option value="from_join">Can join, and save from the month they join</option>
          <option value="closed">Cannot join once it has started</option>
        </select>
      </div>
      <button className="btn" disabled={f.pending}>{f.pending ? 'Creating…' : 'Create savings cycle'}</button>
    </form>
  );
}

export function RecordDepositForm({ cycleId, members }) {
  const f = useF(recordDeposit);
  return (
    <form action={f.run} ref={f.ref}>
      {f.msg}
      <input type="hidden" name="cycle_id" value={cycleId} />
      <div className="grid g4" style={{ gap: 10 }}>
        <div className="field"><label className="small">Member</label><select name="user_id" required defaultValue=""><option value="" disabled>Choose…</option>{members.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}</select></div>
        <div className="field"><label className="small">Amount (₦)</label><input name="amount" type="number" min="1" step="0.01" required /></div>
        <div className="field"><label className="small">Date received</label><input name="paid_on" type="date" required defaultValue={today()} max={today()} /></div>
        <div className="field"><label className="small">Method</label><select name="method" defaultValue="cash"><option value="cash">Cash</option><option value="pos">POS</option><option value="bank_transfer">Bank transfer</option></select></div>
      </div>
      <button className="btn secondary sm" disabled={f.pending}>Record as confirmed</button>
    </form>
  );
}

export function PayoutForm({ cycleId, userId, label }) {
  const f = useF(payOut);
  return (
    <form action={f.run} className="row-actions" style={{ alignItems: 'flex-end' }} onSubmit={(e) => { if (!confirm(`${label}?`)) e.preventDefault(); }}>
      {f.msg}
      <input type="hidden" name="cycle_id" value={cycleId} />
      {userId && <input type="hidden" name="user_id" value={userId} />}
      <div><label className="small">Date paid</label><input name="paid_at" type="date" required defaultValue={today()} max={today()} /></div>
      <div><label className="small">Bank reference</label><input name="reference" type="text" /></div>
      <button className={`btn ${userId ? 'secondary sm' : ''}`} disabled={f.pending}>{f.pending ? 'Saving…' : label}</button>
    </form>
  );
}
