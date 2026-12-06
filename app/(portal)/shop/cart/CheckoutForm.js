'use client';
import { useActionState, useState } from 'react';
import { placeOrder } from '@/app/actions/shop';

export default function CheckoutForm({ total, phone }) {
  const [state, action, pending] = useActionState(placeOrder, null);
  const [delivery, setDelivery] = useState('pickup');
  return (
    <form action={action}>
      {state?.error && <div className="alert error">{state.error}</div>}
      <div className="field">
        <label>How will you get it?</label>
        <div className="radio-group" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <label><input type="radio" name="delivery" value="pickup" checked={delivery === 'pickup'} onChange={() => setDelivery('pickup')} /> Pick up (at a meeting or from the Financial Secretary)</label>
          <label><input type="radio" name="delivery" value="delivery" checked={delivery === 'delivery'} onChange={() => setDelivery('delivery')} /> Deliver to me</label>
        </div>
      </div>
      {delivery === 'delivery' && (
        <div className="field">
          <label htmlFor="address">Delivery address</label>
          <textarea id="address" name="address" required placeholder="House number, street, area, town, state" />
          <div className="hint">Any delivery charge will be agreed with you by the Financial Secretary.</div>
        </div>
      )}
      <div className="field">
        <label htmlFor="phone">Phone number</label>
        <input id="phone" name="phone" type="tel" required defaultValue={phone} />
      </div>
      <div className="field">
        <label htmlFor="member_note">Note (optional)</label>
        <input id="member_note" name="member_note" type="text" placeholder="e.g. I'll collect at the AGM" />
      </div>
      <button className="btn block" disabled={pending}>{pending ? 'Placing order…' : `Place order — ${total}`}</button>
      <p className="small muted" style={{ marginBottom: 0 }}>Next you&apos;ll see the bank details. Pay, then upload your slip on the order page. Items are held for you once the order is placed.</p>
    </form>
  );
}
