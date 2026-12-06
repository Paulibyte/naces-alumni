import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { money, fmtDate } from '@/lib/format';
import { getOrder, orderNo } from '@/lib/shop';
import { cancelMyOrder } from '@/app/actions/shop';
import { OrderStatus, OrderSteps } from '../../ui';
import OrderItems from '../../OrderItems';
import PayOrderForm from './PayOrderForm';
import { getSettings } from '@/lib/settings';

export default async function MyOrder({ params, searchParams }) {
  const user = await requireUser();
  const cfg = await getSettings();
  const sp = await searchParams;
  const o = await getOrder(Number((await params).id));
  if (!o || o.user_id !== user.id) notFound();
  return (
    <div style={{ maxWidth: 820 }}>
      <div className="small"><Link href="/shop/orders">← My orders</Link></div>
      <div className="page-head">
        <div>
          <h1>Order {orderNo(o.id, cfg.order_prefix)}</h1>
          <div className="muted small">Placed {fmtDate(o.created_at)} · {o.delivery === 'delivery' ? 'Delivery' : 'Pick up'}</div>
        </div>
        <OrderStatus status={o.status} />
      </div>
      {sp?.placed && <div className="alert ok">Order placed. Your items are reserved. Pay {money(o.total)} into the account below and upload your slip.</div>}
      <OrderSteps o={o} />
      {o.status === 'cancelled' && <div className="alert error">This order was cancelled{o.cancelled_reason ? `: ${o.cancelled_reason}` : '.'}</div>}
      {o.manager_note && o.status !== 'cancelled' && <div className="alert info">Note from the Financial Secretary: {o.manager_note}</div>}

      {o.status === 'awaiting_payment' && (
        <div className="card">
          <h2>Pay {money(o.total)}</h2>
          <div className="grid g3" style={{ gap: 8, marginBottom: 14, background: 'var(--gold-soft)', padding: 12, borderRadius: 8 }}>
            <div><div className="small muted">Bank</div><b>{cfg.bank_name}</b></div>
            <div><div className="small muted">Account name</div><b>{cfg.account_name}</b></div>
            <div><div className="small muted">Account number</div><b style={{ fontSize: '1.15rem' }}>{cfg.account_number}</b></div>
          </div>
          <p className="small">Use <b>{orderNo(o.id, cfg.order_prefix)}</b> as the transfer narration if your bank allows it.</p>
          <PayOrderForm orderId={o.id} />
          <form action={cancelMyOrder} style={{ marginTop: 14 }}>
            <input type="hidden" name="order_id" value={o.id} />
            <details><summary className="small muted">Cancel this order</summary><button className="btn danger sm" style={{ marginTop: 6 }}>Yes, cancel order</button></details>
          </form>
        </div>
      )}
      {o.status === 'payment_review' && <div className="alert info">Thanks — the Financial Secretary is checking your payment slip. <a href={`/api/files/${o.slip_path}`} target="_blank">View your slip</a></div>}
      {o.status === 'ready' && <div className="alert ok">{o.delivery === 'delivery' ? 'Your order is on its way.' : 'Your order is ready for pickup.'}</div>}

      <div className="card">
        <h2>Items</h2>
        <OrderItems o={o} />
        {o.delivery === 'delivery' && <p className="small muted">Deliver to: {o.address}</p>}
        <p className="small muted" style={{ marginBottom: 0 }}>Phone: {o.phone}{o.member_note ? ` · Your note: ${o.member_note}` : ''}</p>
      </div>
    </div>
  );
}
