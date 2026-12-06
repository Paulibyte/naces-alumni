'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import { addToCart } from '@/app/actions/shop';

export default function AddToCart({ productId, options, optionLabel, max }) {
  const [state, action, pending] = useActionState(addToCart, null);
  return (
    <form action={action}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">{state.ok} <Link href="/shop/cart"><b>View cart &amp; check out →</b></Link></div>}
      <input type="hidden" name="product_id" value={productId} />
      <div className="row-actions" style={{ alignItems: 'flex-end' }}>
        {options.length > 0 && (
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="opt">{optionLabel || 'Option'}</label>
            <select id="opt" name="option" required defaultValue="">
              <option value="" disabled>Choose…</option>
              {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
        )}
        <div className="field" style={{ marginBottom: 0, width: 90 }}>
          <label htmlFor="qty">Quantity</label>
          <input id="qty" name="qty" type="number" min="1" max={Math.min(max, 99)} defaultValue="1" required />
        </div>
        <button className="btn" disabled={pending}>{pending ? 'Adding…' : 'Add to cart'}</button>
      </div>
    </form>
  );
}
