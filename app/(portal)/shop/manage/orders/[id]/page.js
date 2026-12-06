import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { money, fmtDate } from '@/lib/format';
import { SHOP_MANAGERS, getOrder, orderNo } from '@/lib/shop';
import {
  confirmOrderPayment, rejectOrderPayment, markOrderReady, markOrderCompleted, cancelOrder, markOrderPaidInPerson,
} from '@/app/actions/shop';
import { OrderStatus, OrderSteps } from '../../../ui';
import OrderItems from '../../../OrderItems';

export default async function ManageOrder({ params, searchParams }) {
  await requireUser(SHOP_MANAGERS);
  const cfg = await getSettings();
  const sp = await searchParams;
  const o = await getOrder(Number((await params).id));
  if (!o) notFound();
  const open = !['completed', 'cancelled'].includes(o.status);
  return (
    <div style={{ maxWidth: 860 }}>
      <div className="small"><Link href="/shop/manage">← Manage shop</Link></div>
      <div className="page-head">
        <div>
          <h1>Order {orderNo(o.id, cfg.order_prefix)}</h1>
          <div className="muted small">{o.full_name} · {o.phone || o.member_phone} · placed {fmtDate(o.created_at)}</div>
        </div>
        <OrderStatus status={o.status} />
      </div>
      {sp?.error && <div className="alert error">{sp.error}</div>}
      <OrderSteps o={o} />
      {o.status === 'cancelled' && <div className="alert error">Cancelled{o.cancelled_reason ? `: ${o.cancelled_reason}` : ''}. Stock has been returned.</div>}

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2>Items</h2>
          <OrderItems o={o} />
          <p className="small" style={{ marginBottom: 4 }}><b>{o.delivery === 'delivery' ? 'Deliver to:' : 'Pick up'}</b> {o.address || ''}</p>
          {o.member_note && <p className="small muted" style={{ margin: 0 }}>Member&apos;s note: {o.member_note}</p>}
        </div>
        <div className="card">
          <h2>Payment</h2>
          {o.slip_path ? (
            <>
              <a href={`/api/files/${o.slip_path}`} target="_blank">
                {o.slip_path.endsWith('.pdf') ? <div className="slip-thumb" style={{ display: 'grid', placeItems: 'center', width: 110, height: 110 }}>PDF</div> : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/files/${o.slip_path}`} alt="Payment slip" className="slip-thumb" style={{ width: 140, height: 140 }} />
                )}
              </a>
              <div className="small muted">Paid {fmtDate(o.paid_on)}{o.reference ? ` · Ref ${o.reference}` : ''} · uploaded {fmtDate(o.slip_uploaded_at)}</div>
            </>
          ) : o.confirmed_at ? <div className="small">Paid in person.</div> : <div className="small muted">No slip yet.</div>}
          {o.confirmed_at && <div className="small" style={{ marginTop: 6 }}>Confirmed by {o.confirmer}, {fmtDate(o.confirmed_at)}</div>}
          {o.manager_note && <div className="small muted" style={{ marginTop: 6 }}>Note to member: {o.manager_note}</div>}
        </div>
      </div>

      {open && (
        <div className="card">
          <h2>Actions</h2>
          <form className="row-actions">
            <input type="hidden" name="order_id" value={o.id} />
            <input type="text" name="manager_note" placeholder="Note to member (required to reject or cancel)" style={{ flex: 1, minWidth: 240 }} />
            {o.status === 'payment_review' && (
              <>
                <button className="btn" formAction={confirmOrderPayment}>Confirm payment ({money(o.total)})</button>
                <button className="btn danger" formAction={rejectOrderPayment}>Reject slip</button>
              </>
            )}
            {['awaiting_payment', 'payment_review'].includes(o.status) && (
              <button className="btn secondary" formAction={markOrderPaidInPerson}>Mark paid in person</button>
            )}
            {o.status === 'paid' && <button className="btn" formAction={markOrderReady}>{o.delivery === 'delivery' ? 'Mark out for delivery' : 'Mark ready for pickup'}</button>}
            {['paid', 'ready'].includes(o.status) && <button className="btn secondary" formAction={markOrderCompleted}>Mark completed (handed over)</button>}
          </form>
          <form style={{ marginTop: 12 }}>
            <input type="hidden" name="order_id" value={o.id} />
            <details>
              <summary className="small muted">Cancel order…</summary>
              <div className="row-actions" style={{ marginTop: 6 }}>
                <input type="text" name="manager_note" required placeholder="Reason" style={{ flex: 1 }} />
                <button className="btn danger sm" formAction={cancelOrder}>Cancel order and return stock</button>
              </div>
              {['paid', 'ready'].includes(o.status) && <p className="small muted">This order has been paid — arrange the refund with the member outside the app.</p>}
            </details>
          </form>
        </div>
      )}
    </div>
  );
}
