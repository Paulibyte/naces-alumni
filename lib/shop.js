import { query } from './db';

export const SHOP_MANAGERS = ['fin_sec', 'admin'];
export const isShopManager = (u) => u && SHOP_MANAGERS.includes(u.role);

export const orderNo = (id, prefix = 'ORD') => `${prefix}-${String(id).padStart(5, '0')}`;

export const STATUS = {
  awaiting_payment: { label: 'Awaiting payment', cls: 'b-pending' },
  payment_review: { label: 'Payment being checked', cls: 'b-announce' },
  paid: { label: 'Paid — being prepared', cls: 'b-confirmed' },
  ready: { label: 'Ready', cls: 'b-news' },
  completed: { label: 'Completed', cls: 'b-neutral' },
  cancelled: { label: 'Cancelled', cls: 'b-rejected' },
};

export const optionList = (p) =>
  (p.options || '').split(',').map((s) => s.trim()).filter(Boolean);

export async function getProduct(id) {
  const { rows } = await query('SELECT * FROM products WHERE id=$1', [id]);
  const p = rows[0];
  if (!p) return null;
  const { rows: images } = await query('SELECT * FROM product_images WHERE product_id=$1 ORDER BY sort_order, id', [id]);
  p.images = images;
  return p;
}

export async function getCart(userId) {
  const { rows } = await query(
    `SELECT c.product_id, c.option, c.qty, p.name, p.price, p.stock, p.active, p.option_label,
            (SELECT thumb_path FROM product_images i WHERE i.product_id=p.id ORDER BY sort_order, id LIMIT 1) AS thumb
       FROM cart_items c JOIN products p ON p.id=c.product_id
      WHERE c.user_id=$1 ORDER BY c.added_at`,
    [userId]
  );
  const total = rows.reduce((s, r) => s + (r.active ? r.price * r.qty : 0), 0);
  return { items: rows, total: Math.round(total * 100) / 100, count: rows.reduce((s, r) => s + r.qty, 0) };
}

export async function getCartCount(userId) {
  const { rows } = await query('SELECT COALESCE(SUM(qty),0)::int AS n FROM cart_items WHERE user_id=$1', [userId]);
  return rows[0].n;
}

export async function getOrder(id) {
  const { rows } = await query(
    `SELECT o.*, u.full_name, u.phone AS member_phone, u.email, c.full_name AS confirmer
       FROM orders o JOIN users u ON u.id=o.user_id LEFT JOIN users c ON c.id=o.confirmed_by WHERE o.id=$1`,
    [id]
  );
  const o = rows[0];
  if (!o) return null;
  const { rows: items } = await query('SELECT * FROM order_items WHERE order_id=$1 ORDER BY id', [id]);
  o.items = items;
  return o;
}

/** Put stock back for a cancelled order (only for products that track stock). */
export async function restock(db, orderId) {
  const { rows } = await db.query('SELECT product_id, qty FROM order_items WHERE order_id=$1 AND product_id IS NOT NULL', [orderId]);
  for (const r of rows) {
    await db.query('UPDATE products SET stock = stock + $1 WHERE id=$2 AND stock IS NOT NULL', [r.qty, r.product_id]);
  }
}

export async function countOrdersToReview() {
  const { rows } = await query(`SELECT COUNT(*)::int AS n FROM orders WHERE status='payment_review'`);
  return rows[0].n;
}
