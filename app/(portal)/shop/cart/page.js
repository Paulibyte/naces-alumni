import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { money } from '@/lib/format';
import { getCart, isShopManager } from '@/lib/shop';
import { updateCartItem, removeCartItem } from '@/app/actions/shop';
import { ShopNav } from '../ui';
import CheckoutForm from './CheckoutForm';

export default async function Cart() {
  const user = await requireUser();
  const cart = await getCart(user.id);
  const unavailable = cart.items.filter((i) => !i.active || (i.stock !== null && i.qty > i.stock));
  return (
    <>
      <div className="page-head"><h1>Your cart</h1></div>
      <ShopNav active="cart" cartCount={cart.count} manager={isShopManager(user)} />
      {cart.items.length === 0 ? (
        <div className="card empty">Your cart is empty. <Link href="/shop">Browse the shop</Link></div>
      ) : (
        <div className="grid g2" style={{ alignItems: 'start' }}>
          <div className="card">
            {cart.items.map((i) => (
              <div key={`${i.product_id}-${i.option}`} className="doc-row">
                {i.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/files/${i.thumb}`} alt="" className="slip-thumb" />
                ) : <div className="slip-thumb" />}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link href={`/shop/${i.product_id}`}><b>{i.name}</b></Link>
                  {i.option && <div className="small muted">{i.option_label || 'Option'}: {i.option}</div>}
                  <div className="small">{money(i.price)} each</div>
                  {!i.active && <div className="small" style={{ color: 'var(--red)' }}>No longer available — please remove</div>}
                  {i.active && i.stock !== null && i.qty > i.stock && <div className="small" style={{ color: 'var(--red)' }}>Only {i.stock} left — reduce the quantity</div>}
                </div>
                <form action={updateCartItem} className="row-actions">
                  <input type="hidden" name="product_id" value={i.product_id} />
                  <input type="hidden" name="option" value={i.option} />
                  <input name="qty" type="number" min="0" max="99" defaultValue={i.qty} style={{ width: 64 }} aria-label="Quantity" />
                  <button className="btn secondary sm">Update</button>
                  <button className="link-btn" formAction={removeCartItem}>Remove</button>
                </form>
                <div className="num" style={{ minWidth: 90 }}><b>{money(i.price * i.qty)}</b></div>
              </div>
            ))}
            <div className="doc-row" style={{ justifyContent: 'space-between' }}>
              <b>Total</b><b style={{ fontSize: '1.2rem' }}>{money(cart.total)}</b>
            </div>
          </div>
          <div className="card">
            <h2>Check out</h2>
            {unavailable.length > 0 ? (
              <div className="alert error">Fix the items marked in red before checking out.</div>
            ) : (
              <CheckoutForm total={money(cart.total)} phone={user.phone || ''} />
            )}
          </div>
        </div>
      )}
    </>
  );
}
