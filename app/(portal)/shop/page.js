import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { money } from '@/lib/format';
import { isShopManager, getCartCount } from '@/lib/shop';
import { ShopNav } from './ui';

export default async function Shop({ searchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const cat = (sp?.cat || '').toString();
  const { rows: products } = await query(
    `SELECT p.*, (SELECT thumb_path FROM product_images i WHERE i.product_id=p.id ORDER BY sort_order, id LIMIT 1) AS thumb
       FROM products p WHERE p.active AND ($1 = '' OR p.category = $1) ORDER BY p.created_at DESC`,
    [cat]
  );
  const { rows: cats } = await query(`SELECT DISTINCT category FROM products WHERE active AND category IS NOT NULL ORDER BY 1`);
  const cartCount = await getCartCount(user.id);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Shop</h1>
          <div className="muted">Association souvenirs, uniforms and more. Order here, pay by bank transfer, upload your slip.</div>
        </div>
      </div>
      <ShopNav active="shop" cartCount={cartCount} manager={isShopManager(user)} />
      {cats.length > 1 && (
        <div className="row-actions" style={{ marginBottom: 14 }}>
          <Link href="/shop" className={`chip ${!cat ? 'on' : ''}`}>All</Link>
          {cats.map((c) => <Link key={c.category} href={`/shop?cat=${encodeURIComponent(c.category)}`} className={`chip ${cat === c.category ? 'on' : ''}`}>{c.category}</Link>)}
        </div>
      )}
      {products.length === 0 && <div className="card empty">No items in the shop yet.</div>}
      <div className="product-grid">
        {products.map((p) => (
          <Link key={p.id} href={`/shop/${p.id}`} className="product-card">
            {p.thumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/files/${p.thumb}`} alt="" loading="lazy" />
            ) : <div className="album-empty">No picture</div>}
            <div className="album-info">
              <div className="product-name">{p.name}</div>
              <div><b>{money(p.price)}</b></div>
              {p.stock === 0 ? <span className="badge b-rejected">Sold out</span> : p.stock !== null && p.stock <= 5 ? <span className="small" style={{ color: 'var(--red)' }}>Only {p.stock} left</span> : null}
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
