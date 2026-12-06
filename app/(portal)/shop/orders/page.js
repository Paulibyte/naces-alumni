import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { query } from '@/lib/db';
import { money, fmtDate } from '@/lib/format';
import { isShopManager, getCartCount, orderNo } from '@/lib/shop';
import { ShopNav, OrderStatus } from '../ui';

export default async function MyOrders() {
  const user = await requireUser();
  const cfg = await getSettings();
  const { rows } = await query(
    `SELECT o.*, (SELECT string_agg(i.qty || ' × ' || i.name, ', ') FROM order_items i WHERE i.order_id=o.id) AS summary
       FROM orders o WHERE o.user_id=$1 ORDER BY o.created_at DESC`,
    [user.id]
  );
  return (
    <>
      <div className="page-head"><h1>My orders</h1></div>
      <ShopNav active="orders" cartCount={await getCartCount(user.id)} manager={isShopManager(user)} />
      <div className="card">
        {rows.length === 0 ? <div className="empty">No orders yet.</div> : (
          <table>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/shop/orders/${o.id}`}><b>{orderNo(o.id, cfg.order_prefix)}</b></Link><div className="small muted">{o.summary}</div><div className="small muted">{fmtDate(o.created_at)}</div></td>
                  <td className="num">{money(o.total)}</td>
                  <td><OrderStatus status={o.status} />{o.status === 'awaiting_payment' && <div><Link className="small" href={`/shop/orders/${o.id}`}>Pay now →</Link></div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
