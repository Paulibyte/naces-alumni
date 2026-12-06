import Link from 'next/link';
import { STATUS, orderNo } from '@/lib/shop';

export function OrderStatus({ status }) {
  const s = STATUS[status];
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
}

export function ShopNav({ active, cartCount, manager }) {
  return (
    <div className="row-actions" style={{ marginBottom: 16 }}>
      <Link href="/shop" className={`btn sm ${active === 'shop' ? '' : 'secondary'}`}>Shop</Link>
      <Link href="/shop/cart" className={`btn sm ${active === 'cart' ? '' : 'secondary'}`}>Cart{cartCount ? ` (${cartCount})` : ''}</Link>
      <Link href="/shop/orders" className={`btn sm ${active === 'orders' ? '' : 'secondary'}`}>My orders</Link>
      {manager && <Link href="/shop/manage" className={`btn sm ${active === 'manage' ? '' : 'secondary'}`} style={{ marginLeft: 'auto' }}>Manage shop</Link>}
    </div>
  );
}

export function OrderSteps({ o }) {
  if (o.status === 'cancelled') return null;
  const steps = [
    ['awaiting_payment', 'Order placed'],
    ['payment_review', 'Slip uploaded'],
    ['paid', 'Payment confirmed'],
    ['ready', o.delivery === 'delivery' ? 'Out for delivery' : 'Ready for pickup'],
    ['completed', 'Completed'],
  ];
  const idx = steps.findIndex(([k]) => k === o.status);
  return (
    <ol className="steps">
      {steps.map(([k, l], i) => <li key={k} className={i <= idx ? 'done' : ''}>{l}</li>)}
    </ol>
  );
}

export { orderNo };
