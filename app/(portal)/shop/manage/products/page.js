import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { money } from '@/lib/format';
import { SHOP_MANAGERS } from '@/lib/shop';
import Collapsible from '@/app/components/Collapsible';
import ProductForm from './ProductForm';

export default async function Products() {
  await requireUser(SHOP_MANAGERS);
  const { rows } = await query(
    `SELECT p.*, (SELECT thumb_path FROM product_images i WHERE i.product_id=p.id ORDER BY sort_order, id LIMIT 1) AS thumb,
            (SELECT COALESCE(SUM(oi.qty),0) FROM order_items oi JOIN orders o ON o.id=oi.order_id
              WHERE oi.product_id=p.id AND o.status IN ('paid','ready','completed'))::int AS sold
       FROM products p ORDER BY p.active DESC, p.created_at DESC`
  );
  return (
    <>
      <div className="small"><Link href="/shop/manage">← Manage shop</Link></div>
      <div className="page-head"><div><h1>Products</h1><div className="muted">What members can buy.</div></div></div>
      <Collapsible title="Add a product" defaultOpen={rows.length === 0}><ProductForm /></Collapsible>
      <div className="card">
        {rows.length === 0 ? <div className="empty">No products yet.</div> : (
          <table>
            <thead><tr><th></th><th>Product</th><th className="num">Price</th><th>Stock</th><th>Sold</th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} style={p.active ? undefined : { opacity: 0.55 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <td>{p.thumb ? <img src={`/api/files/${p.thumb}`} alt="" className="slip-thumb" style={{ width: 48, height: 48 }} /> : null}</td>
                  <td><Link href={`/shop/manage/products/${p.id}`}><b>{p.name}</b></Link> {!p.active && <span className="badge b-neutral">Hidden</span>}<div className="small muted">{p.category}{p.options ? ` · ${p.option_label}: ${p.options}` : ''}</div></td>
                  <td className="num">{money(p.price)}</td>
                  <td>{p.stock === null ? <span className="muted small">No limit</span> : p.stock === 0 ? <span className="badge b-rejected">Sold out</span> : p.stock}</td>
                  <td>{p.sold}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
