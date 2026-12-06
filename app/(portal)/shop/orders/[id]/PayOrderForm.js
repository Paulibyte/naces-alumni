'use client';
import { useActionState } from 'react';
import { submitOrderPayment } from '@/app/actions/shop';

export default function PayOrderForm({ orderId }) {
  const [state, action, pending] = useActionState(submitOrderPayment, null);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form action={action}>
      {state?.error && <div className="alert error">{state.error}</div>}
      <input type="hidden" name="order_id" value={orderId} />
      <div className="grid g3" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="slip">Payment slip</label>
          <input id="slip" name="slip" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf" />
        </div>
        <div className="field">
          <label htmlFor="paid_on">Date paid</label>
          <input id="paid_on" name="paid_on" type="date" required max={today} defaultValue={today} />
        </div>
        <div className="field">
          <label htmlFor="reference">Reference (optional)</label>
          <input id="reference" name="reference" type="text" />
        </div>
      </div>
      <button className="btn" disabled={pending}>{pending ? 'Uploading…' : 'Submit payment slip'}</button>
    </form>
  );
}
