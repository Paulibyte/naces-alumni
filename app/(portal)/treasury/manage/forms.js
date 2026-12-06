'use client';
import { useActionState, useEffect, useRef } from 'react';
import { requestWithdrawal, recordIncome, setOpeningBalance, recordBankCheck, markWithdrawalPaid } from '@/app/actions/treasury';

function useForm(action) {
  const [state, run, pending] = useActionState(action, null);
  const ref = useRef(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  const msg = (state?.error && <div className="alert error">{state.error}</div>) || (state?.ok && typeof state.ok === 'string' && <div className="alert ok">{state.ok}</div>);
  return { run, pending, ref, msg };
}
const today = () => new Date().toISOString().slice(0, 10);

export function WithdrawalForm() {
  const f = useForm(requestWithdrawal);
  return (
    <form action={f.run} ref={f.ref}>
      {f.msg}
      <div className="field"><label htmlFor="w_purpose">Purpose (every member will see this)</label><input id="w_purpose" name="purpose" type="text" required placeholder="e.g. Burial support for the family of late Mr. Okeke" /></div>
      <div className="grid g3" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="w_amount">Amount (₦)</label><input id="w_amount" name="amount" type="number" min="1" step="0.01" required /></div>
        <div className="field"><label htmlFor="w_payee">Paid to</label><input id="w_payee" name="payee" type="text" required placeholder="Person or business" /></div>
        <div className="field"><label htmlFor="w_date">Date needed</label><input id="w_date" name="entry_date" type="date" defaultValue={today()} /></div>
      </div>
      <button className="btn" disabled={f.pending}>{f.pending ? 'Sending…' : 'Send for authorisation'}</button>
    </form>
  );
}

export function PayForm({ id }) {
  const f = useForm(markWithdrawalPaid);
  return (
    <form action={f.run} ref={f.ref} className="row-actions" style={{ alignItems: 'flex-end' }}>
      {f.msg}
      <input type="hidden" name="id" value={id} />
      <div><label className="small">Date paid</label><input name="paid_at" type="date" required defaultValue={today()} max={today()} /></div>
      <div><label className="small">Bank reference</label><input name="reference" type="text" /></div>
      <div><label className="small">Receipt / transfer proof</label><input name="receipt" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf" /></div>
      <button className="btn sm" disabled={f.pending}>{f.pending ? 'Saving…' : 'Mark paid'}</button>
    </form>
  );
}

export function IncomeForm() {
  const f = useForm(recordIncome);
  return (
    <form action={f.run} ref={f.ref}>
      {f.msg}
      <div className="field"><label htmlFor="i_purpose">What is it?</label><input id="i_purpose" name="purpose" type="text" required placeholder="e.g. Bank interest, Sponsorship from …" /></div>
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="i_amount">Amount (₦)</label><input id="i_amount" name="amount" type="number" min="1" step="0.01" required /></div>
        <div className="field"><label htmlFor="i_date">Date received</label><input id="i_date" name="entry_date" type="date" required defaultValue={today()} max={today()} /></div>
      </div>
      <p className="small muted">Dues, levies, donations, shop sales and savings are added automatically when confirmed — only record other money here.</p>
      <button className="btn secondary" disabled={f.pending}>Record income</button>
    </form>
  );
}

export function OpeningForm({ current, date }) {
  const f = useForm(setOpeningBalance);
  return (
    <form action={f.run}>
      {f.msg}
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="o_amount">Balance in the bank (₦)</label><input id="o_amount" name="amount" type="number" min="0" step="0.01" required defaultValue={current || ''} /></div>
        <div className="field"><label htmlFor="o_date">As at</label><input id="o_date" name="entry_date" type="date" required defaultValue={date || today()} /></div>
      </div>
      <p className="small muted">The money that was already in the association account before payments started being recorded in this app.</p>
      <button className="btn secondary" disabled={f.pending}>Save opening balance</button>
    </form>
  );
}

export function BankCheckForm() {
  const f = useForm(recordBankCheck);
  return (
    <form action={f.run} ref={f.ref}>
      {f.msg}
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="b_date">Statement date</label><input id="b_date" name="as_of" type="date" required defaultValue={today()} max={today()} /></div>
        <div className="field"><label htmlFor="b_bal">Closing balance on the statement (₦)</label><input id="b_bal" name="bank_balance" type="number" step="0.01" required /></div>
      </div>
      <div className="field"><label htmlFor="b_note">Explanation if it doesn&apos;t match (optional)</label><input id="b_note" name="note" type="text" placeholder="e.g. Bank charges of ₦1,250 not yet recorded" /></div>
      <div className="field"><label htmlFor="b_file">Statement copy (optional, executives only)</label><input id="b_file" name="statement" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" /></div>
      <button className="btn secondary" disabled={f.pending}>Record bank check</button>
    </form>
  );
}
