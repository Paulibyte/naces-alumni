'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { query, withTransaction, audit } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { savePhoto, saveSlip, removeUpload, hasFile } from '@/lib/uploads';
import { SHOP_MANAGERS, getProduct, optionList, restock, orderNo } from '@/lib/shop';
import { money } from '@/lib/format';

const str = (v) => (v == null ? '' : String(v).trim());
const MAX_IMAGES = 6;

function refresh(extra = []) {
  ['/shop', '/shop/cart', '/shop/orders', '/shop/manage', '/shop/manage/products', ...extra].forEach((p) => revalidatePath(p));
  revalidatePath('/', 'layout');
}

/* ---------------- Products (Fin Sec / Admin) ---------------- */

export async function saveProduct(_prev, fd) {
  const user = await requireUser(SHOP_MANAGERS);
  const id = Number(fd.get('id')) || null;
  const name = str(fd.get('name'));
  const description = str(fd.get('description')) || null;
  const category = str(fd.get('category')) || null;
  const price = Math.round(parseFloat(str(fd.get('price')).replace(/,/g, '')) * 100) / 100;
  const stockRaw = str(fd.get('stock'));
  const stock = stockRaw === '' ? null : Number(stockRaw);
  const options = optionList({ options: str(fd.get('options')) }).join(', ') || null;
  const optionLabel = options ? str(fd.get('option_label')) || 'Option' : null;
  const files = fd.getAll('images').filter(hasFile);

  if (name.length < 2) return { error: 'Enter the product name.' };
  if (!(price > 0)) return { error: 'Enter a price above zero.' };
  if (stock !== null && !(Number.isInteger(stock) && stock >= 0)) return { error: 'Stock must be a whole number (or leave blank for no limit).' };

  let existing = [];
  if (id) {
    const p = await getProduct(id);
    if (!p) return { error: 'Product not found.' };
    existing = p.images;
  }
  if (existing.length + files.length > MAX_IMAGES) return { error: `A product can have at most ${MAX_IMAGES} pictures.` };

  // Process pictures first, so a bad file doesn't leave a half-saved product
  const saved = [];
  for (const f of files) {
    try {
      saved.push(await savePhoto(Buffer.from(await f.arrayBuffer()), 'products', 1200, 400));
    } catch (e) {
      for (const s of saved) { await removeUpload(s.path); await removeUpload(s.thumb); }
      return { error: `${f.name}: ${e.message}` };
    }
  }

  const productId = await withTransaction(async (db) => {
    let pid = id;
    if (id) {
      await db.query(
        `UPDATE products SET name=$1, description=$2, category=$3, price=$4, stock=$5, options=$6, option_label=$7 WHERE id=$8`,
        [name, description, category, price, stock, options, optionLabel, id]
      );
    } else {
      const { rows } = await db.query(
        `INSERT INTO products (name, description, category, price, stock, options, option_label, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [name, description, category, price, stock, options, optionLabel, user.id]
      );
      pid = rows[0].id;
    }
    for (const [i, s] of saved.entries()) {
      await db.query('INSERT INTO product_images (product_id, path, thumb_path, sort_order) VALUES ($1,$2,$3,$4)', [
        pid, s.path, s.thumb, existing.length + i,
      ]);
    }
    await audit(db, user.id, id ? 'shop.product.update' : 'shop.product.create', { product_id: pid, name, price, stock });
    return pid;
  });
  refresh([`/shop/${productId}`, `/shop/manage/products/${productId}`]);
  if (!id) redirect(`/shop/manage/products/${productId}?created=1`);
  return { ok: 'Product saved.', at: Date.now() };
}

export async function deleteProductImage(fd) {
  await requireUser(SHOP_MANAGERS);
  const imgId = Number(fd.get('image_id'));
  const { rows } = await query('DELETE FROM product_images WHERE id=$1 RETURNING product_id, path, thumb_path', [imgId]);
  if (!rows[0]) return;
  await removeUpload(rows[0].path);
  await removeUpload(rows[0].thumb_path);
  refresh([`/shop/${rows[0].product_id}`, `/shop/manage/products/${rows[0].product_id}`]);
}

export async function setProductActive(fd) {
  const user = await requireUser(SHOP_MANAGERS);
  const id = Number(fd.get('id'));
  const active = str(fd.get('active')) === '1';
  await query('UPDATE products SET active=$1 WHERE id=$2', [active, id]);
  await audit({ query }, user.id, active ? 'shop.product.show' : 'shop.product.hide', { product_id: id });
  refresh([`/shop/${id}`, `/shop/manage/products/${id}`]);
}
export async function hideProduct(fd) { fd.set('active', '0'); return setProductActive(fd); }
export async function showProduct(fd) { fd.set('active', '1'); return setProductActive(fd); }

/* ---------------- Cart ---------------- */

export async function addToCart(_prev, fd) {
  const user = await requireUser();
  const productId = Number(fd.get('product_id'));
  const option = str(fd.get('option'));
  const qty = Number(fd.get('qty')) || 1;
  const p = await getProduct(productId);
  if (!p || !p.active) return { error: 'This item is no longer available.' };
  const opts = optionList(p);
  if (opts.length && !opts.includes(option)) return { error: `Choose a ${(p.option_label || 'option').toLowerCase()}.` };
  if (!opts.length && option) return { error: 'Invalid option.' };
  if (!(qty >= 1 && qty <= 99)) return { error: 'Choose a quantity between 1 and 99.' };
  const { rows } = await query('SELECT COALESCE(SUM(qty),0)::int AS n FROM cart_items WHERE user_id=$1 AND product_id=$2', [user.id, productId]);
  if (p.stock !== null && rows[0].n + qty > p.stock)
    return { error: p.stock === 0 ? 'Sorry, this item is out of stock.' : `Only ${p.stock} left${rows[0].n ? ` (you already have ${rows[0].n} in your cart)` : ''}.` };
  await query(
    `INSERT INTO cart_items (user_id, product_id, option, qty) VALUES ($1,$2,$3,$4)
     ON CONFLICT (user_id, product_id, option) DO UPDATE SET qty = LEAST(cart_items.qty + EXCLUDED.qty, 99)`,
    [user.id, productId, option, qty]
  );
  refresh();
  return { ok: `Added to cart.`, at: Date.now() };
}

export async function updateCartItem(fd) {
  const user = await requireUser();
  const productId = Number(fd.get('product_id'));
  const option = str(fd.get('option'));
  const qty = Number(fd.get('qty'));
  if (!qty || qty < 1) {
    await query('DELETE FROM cart_items WHERE user_id=$1 AND product_id=$2 AND option=$3', [user.id, productId, option]);
  } else {
    await query('UPDATE cart_items SET qty=$4 WHERE user_id=$1 AND product_id=$2 AND option=$3', [user.id, productId, option, Math.min(qty, 99)]);
  }
  refresh();
}
export async function removeCartItem(fd) { fd.set('qty', '0'); return updateCartItem(fd); }

/* ---------------- Orders (member) ---------------- */

export async function placeOrder(_prev, fd) {
  const user = await requireUser();
  const delivery = str(fd.get('delivery')) === 'delivery' ? 'delivery' : 'pickup';
  const address = str(fd.get('address')) || null;
  const phone = str(fd.get('phone')) || null;
  const note = str(fd.get('member_note')) || null;
  if (delivery === 'delivery' && (!address || address.length < 8)) return { error: 'Enter the delivery address.' };
  if (!phone || !/^[0-9+\s-]{7,20}$/.test(phone)) return { error: 'Enter a phone number we can reach you on.' };

  let orderId;
  try {
    orderId = await withTransaction(async (db) => {
      const { rows: cart } = await db.query(
        `SELECT c.product_id, c.option, c.qty FROM cart_items c WHERE c.user_id=$1 ORDER BY c.product_id FOR UPDATE`,
        [user.id]
      );
      if (!cart.length) throw new Error('Your cart is empty.');
      const items = [];
      for (const c of cart) {
        const { rows: [p] } = await db.query('SELECT * FROM products WHERE id=$1 FOR UPDATE', [c.product_id]);
        if (!p || !p.active) throw new Error('An item in your cart is no longer available. Remove it and try again.');
        if (p.stock !== null) {
          // total of this product across all options in the cart
          const want = cart.filter((x) => x.product_id === p.id).reduce((s, x) => s + x.qty, 0);
          if (want > p.stock) throw new Error(p.stock === 0 ? `${p.name} has just sold out.` : `Only ${p.stock} ${p.name} left. Reduce the quantity and try again.`);
        }
        items.push({ ...c, name: p.name, price: p.price, tracks: p.stock !== null });
      }
      const total = Math.round(items.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100;
      const { rows: [o] } = await db.query(
        `INSERT INTO orders (user_id, total, delivery, address, phone, member_note) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [user.id, total, delivery, delivery === 'delivery' ? address : null, phone, note]
      );
      for (const i of items) {
        await db.query(
          'INSERT INTO order_items (order_id, product_id, name, option, unit_price, qty) VALUES ($1,$2,$3,$4,$5,$6)',
          [o.id, i.product_id, i.name, i.option, i.price, i.qty]
        );
        if (i.tracks) await db.query('UPDATE products SET stock = stock - $1 WHERE id=$2', [i.qty, i.product_id]); // reserve
      }
      await db.query('DELETE FROM cart_items WHERE user_id=$1', [user.id]);
      await audit(db, user.id, 'shop.order.place', { order_id: o.id, total });
      return o.id;
    });
  } catch (e) {
    return { error: e.message };
  }
  refresh();
  redirect(`/shop/orders/${orderId}?placed=1`);
}

export async function submitOrderPayment(_prev, fd) {
  const user = await requireUser();
  const id = Number(fd.get('order_id'));
  const paidOn = str(fd.get('paid_on'));
  const reference = str(fd.get('reference')) || null;
  const { rows } = await query('SELECT * FROM orders WHERE id=$1 AND user_id=$2', [id, user.id]);
  const o = rows[0];
  if (!o || o.status !== 'awaiting_payment') return { error: 'This order is not waiting for payment.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || paidOn > new Date().toISOString().slice(0, 10)) return { error: 'Enter the date you paid.' };
  let slip;
  try {
    slip = await saveSlip(fd.get('slip'), user.id);
  } catch (e) {
    return { error: e.message };
  }
  if (o.slip_path) await removeUpload(o.slip_path); // replacing a rejected slip
  await query(
    `UPDATE orders SET status='payment_review', slip_path=$1, paid_on=$2, reference=$3, slip_uploaded_at=now(), manager_note=NULL, updated_at=now()
      WHERE id=$4 AND status='awaiting_payment'`,
    [slip, paidOn, reference, id]
  );
  await audit({ query }, user.id, 'shop.order.pay', { order_id: id });
  refresh([`/shop/orders/${id}`, `/shop/manage/orders/${id}`]);
  return { ok: true };
}

export async function cancelMyOrder(fd) {
  const user = await requireUser();
  const id = Number(fd.get('order_id'));
  await withTransaction(async (db) => {
    const { rows } = await db.query(
      `UPDATE orders SET status='cancelled', cancelled_reason='Cancelled by member', updated_at=now()
        WHERE id=$1 AND user_id=$2 AND status='awaiting_payment' RETURNING id`,
      [id, user.id]
    );
    if (rows[0]) {
      await restock(db, id);
      await audit(db, user.id, 'shop.order.cancel_member', { order_id: id });
    }
  });
  refresh([`/shop/orders/${id}`]);
}

/* ---------------- Orders (Fin Sec / Admin) ---------------- */

async function managerUpdate(fd, from, to, { requireNote = false, label } = {}) {
  const user = await requireUser(SHOP_MANAGERS);
  const id = Number(fd.get('order_id'));
  const note = str(fd.get('manager_note')) || null;
  if (requireNote && !note) redirect(`/shop/manage/orders/${id}?error=${encodeURIComponent('Add a note for the member explaining why.')}`);
  await withTransaction(async (db) => {
    const extra =
      to === 'paid' ? ', confirmed_by=$4, confirmed_at=now()' :
      to === 'awaiting_payment' ? ', slip_path=NULL, paid_on=NULL, reference=NULL, slip_uploaded_at=NULL' :
      to === 'cancelled' ? ', cancelled_reason=$3' : '';
    const params = [to, id, note];
    if (to === 'paid') params.push(user.id);
    const { rows } = await db.query(
      `UPDATE orders SET status=$1, manager_note=COALESCE($3, manager_note), updated_at=now()${extra}
        WHERE id=$2 AND status = ANY($${params.length + 1}::text[]) RETURNING slip_path, total`,
      [...params, from]
    );
    if (!rows[0]) return;
    if (to === 'cancelled') await restock(db, id);
    await audit(db, user.id, `shop.order.${label || to}`, { order_id: id, note, total: rows[0].total });
  });
  refresh([`/shop/orders/${id}`, `/shop/manage/orders/${id}`]);
}

export async function confirmOrderPayment(fd) { return managerUpdate(fd, ['payment_review'], 'paid', { label: 'confirm' }); }
export async function rejectOrderPayment(fd) { return managerUpdate(fd, ['payment_review'], 'awaiting_payment', { requireNote: true, label: 'reject_payment' }); }
export async function markOrderReady(fd) { return managerUpdate(fd, ['paid'], 'ready'); }
export async function markOrderCompleted(fd) { return managerUpdate(fd, ['paid', 'ready'], 'completed'); }
export async function cancelOrder(fd) {
  return managerUpdate(fd, ['awaiting_payment', 'payment_review', 'paid', 'ready'], 'cancelled', { requireNote: true });
}

/** Fin Sec records a cash/POS payment made in person (no slip). */
export async function markOrderPaidInPerson(fd) {
  const user = await requireUser(SHOP_MANAGERS);
  const id = Number(fd.get('order_id'));
  const { rows } = await query(
    `UPDATE orders SET status='paid', confirmed_by=$1, confirmed_at=now(), paid_on=CURRENT_DATE,
            manager_note=COALESCE(NULLIF($3,''), 'Paid in person'), updated_at=now()
      WHERE id=$2 AND status IN ('awaiting_payment','payment_review') RETURNING total`,
    [user.id, id, str(fd.get('manager_note'))]
  );
  if (rows[0]) await audit({ query }, user.id, 'shop.order.paid_in_person', { order_id: id, total: rows[0].total, order: orderNo(id), amount: money(rows[0].total) });
  refresh([`/shop/orders/${id}`, `/shop/manage/orders/${id}`]);
}
