import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { money } from '@/lib/format';
import { getProduct, optionList, isShopManager, getCartCount } from '@/lib/shop';
import PostBody from '@/app/components/PostBody';
import { ShopNav } from '../ui';
import AddToCart from './AddToCart';
import ProductImages from './ProductImages';

export default async function ProductPage({ params }) {
  const user = await requireUser();
  const p = await getProduct(Number((await params).id));
  const manager = isShopManager(user);
  if (!p || (!p.active && !manager)) notFound();
  const cartCount = await getCartCount(user.id);
  return (
    <>
      <ShopNav active="shop" cartCount={cartCount} manager={manager} />
      {!p.active && <div className="alert info">Hidden from the shop. Members can&apos;t see this item.</div>}
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <ProductImages images={p.images} />
        <div className="card">
          {p.category && <div className="small muted">{p.category}</div>}
          <h1 style={{ margin: '4px 0 6px' }}>{p.name}</h1>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: 10 }}>{money(p.price)}</div>
          {p.stock === 0 ? <div className="alert error">Sold out</div> : p.stock !== null && <div className="small muted" style={{ marginBottom: 10 }}>{p.stock} in stock</div>}
          {p.stock !== 0 && p.active && <AddToCart productId={p.id} options={optionList(p)} optionLabel={p.option_label} max={p.stock ?? 99} />}
          {p.description && <div style={{ marginTop: 16 }}><PostBody text={p.description} /></div>}
          {manager && <div style={{ marginTop: 14 }}><Link className="btn secondary sm" href={`/shop/manage/products/${p.id}`}>Edit product</Link></div>}
        </div>
      </div>
    </>
  );
}
