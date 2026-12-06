import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { query } from '@/lib/db';
import { money, fmtDate } from '@/lib/format';
import { SHOP_MANAGERS, STATUS, orderNo, getCartCount } from '@/lib/shop';
import { ShopNav, OrderStatus } from '../ui';

const TABS = [
  ['todo', 'Needs action', ['payment_review', 'paid', 'ready']],
  ['awaiting_payment', 'Awaiting payment', ['awaiting_payment']],
  ['completed', 'Completed', ['completed']],
  ['cancelled', 'Cancelled', ['cancelled']],
];

export default async function ManageShop({ searchParams }) {
  const user = await requireUser(SHOP_MANAGERS);
  const cfg = await getSettings();
  const sp = await searchParams;
  const tab = TABS.find((t) => t[0] === sp?.tab) || TABS[0];
  const { rows: orders } = await query(
    `SELECT o.*, u.full_name, (SELECT string_agg(i.qty || ' × ' || i.name || CASE WHEN i.option<>'' THEN ' (' || i.option || ')' ELSE '' END, ', ') FROM order_items i WHERE i.order_id=o.id) AS summary
       FROM orders o JOIN users u ON u.id=o.user_id WHERE o.status = ANY($1::text[])
      ORDER BY CASE o.status WHEN 'payment_review' THEN 0 WHEN 'paid' THEN 1 WHEN 'ready' THEN 2 ELSE 3 END, o.created_at DESC LIMIT 200`,
    [tab[2]]
  );
  const { rows: counts } = await query(`SELECT status, COUNT(*)::int AS n FROM orders GROUP BY status`);
  const c = Object.fromEntries(counts.map((r) => [r.status, r.n]));
  const { rows: [sales] } = await query(`SELECT COALESCE(SUM(total),0) AS paid FROM orders WHERE status IN ('paid','ready','completed')`);
  return (
    <>
      <div className="page-head">
        <div><h1>Manage shop</h1><div className="muted">Confirm payments, prepare and hand over orders.</div></div>
        <Link href="/shop/manage/products" className="btn secondary">Products</Link>
      </div>
      <ShopNav active="manage" cartCount={await getCartCount(user.id)} manager />
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="stat wait"><div className="label">Slips to check</div><div className="value">{c.payment_review || 0}</div></div>
        <div className="stat good"><div className="label">Paid, to prepare</div><div className="value">{(c.paid || 0) + (c.ready || 0)}</div></div>
        <div className="stat"><div className="label">Awaiting payment</div><div className="value">{c.awaiting_payment || 0}</div></div>
        <div className="stat good"><div className="label">Sales (confirmed)</div><div className="value">{money(sales.paid)}</div></div>
      </div>
      <div className="row-actions" style={{ marginBottom: 12 }}>
        {TABS.map(([k, l, st]) => (
          <Link key={k} href={`/shop/manage?tab=${k}`} className={`btn sm ${tab[0] === k ? '' : 'secondary'}`}>
            {l} ({st.reduce((s, x) => s + (c[x] || 0), 0)})
          </Link>
        ))}
      </div>
      <div className="card">
        {orders.length === 0 ? <div className="empty">No orders here.</div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Order</th><th>Member</th><th className="num">Total</th><th>Status</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td><Link href={`/shop/manage/orders/${o.id}`}><b>{orderNo(o.id, cfg.order_prefix)}</b></Link><div className="small muted">{o.summary}</div><div className="small muted">{fmtDate(o.created_at)} · {o.delivery === 'delivery' ? 'Delivery' : 'Pick up'}</div></td>
                    <td>{o.full_name}</td>
                    <td className="num">{money(o.total)}</td>
                    <td><OrderStatus status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="small muted">Statuses: {Object.values(STATUS).map((s) => s.label).join(' → ')}.</p>
    </>
  );
}
