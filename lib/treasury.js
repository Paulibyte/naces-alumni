import { query } from './db';
import { round2 } from './format';

export const TREASURY_ROLES = ['fin_sec', 'treasurer', 'admin'];
export const AUTHORISER_ROLES = ['president', 'admin'];
export const isTreasury = (u) => u && TREASURY_ROLES.includes(u.role);
export const isAuthoriser = (u) => u && AUTHORISER_ROLES.includes(u.role);

/**
 * The association account, worked out from everything the app records:
 *   opening balance
 * + confirmed dues/levies/donations + paid shop orders + confirmed savings deposits + other income
 * − paid withdrawals − savings paid out
 */
export async function getBalance() {
  const { rows: [r] } = await query(`
    SELECT
      COALESCE((SELECT SUM(amount) FROM treasury_entries WHERE kind='opening'),0)                         AS opening,
      COALESCE((SELECT SUM(amount) FROM payments WHERE status='confirmed' AND method <> 'opening_balance'),0) AS dues,
      COALESCE((SELECT SUM(total) FROM orders WHERE status IN ('paid','ready','completed')),0)            AS shop,
      COALESCE((SELECT SUM(amount) FROM savings_deposits WHERE status='confirmed'),0)                     AS savings_in,
      COALESCE((SELECT SUM(amount) FROM treasury_entries WHERE kind='income' AND status='paid'),0)        AS other_income,
      COALESCE((SELECT SUM(amount) FROM treasury_entries WHERE kind='expense' AND status='paid'),0)       AS expenses,
      COALESCE((SELECT SUM(amount) FROM savings_payouts),0)                                               AS savings_out,
      (SELECT entry_date FROM treasury_entries WHERE kind='opening')                                      AS opening_date
  `);
  const income = round2(r.dues + r.shop + r.savings_in + r.other_income);
  const out = round2(r.expenses + r.savings_out);
  const balance = round2(r.opening + income - out);
  const savingsHeld = round2(r.savings_in - r.savings_out);
  return { ...r, income, out, balance, savingsHeld, associationFunds: round2(balance - savingsHeld) };
}

/** Money in and out per month for the last N months (newest first). */
export async function getMonthlyFlow(months = 12) {
  const { rows } = await query(
    `WITH ins AS (
        SELECT to_char(paid_on,'YYYY-MM') m, amount, 'dues' src FROM payments WHERE status='confirmed' AND method <> 'opening_balance'
        UNION ALL SELECT to_char(confirmed_at AT TIME ZONE 'Africa/Lagos','YYYY-MM'), total, 'shop' FROM orders WHERE status IN ('paid','ready','completed') AND confirmed_at IS NOT NULL
        UNION ALL SELECT to_char(paid_on,'YYYY-MM'), amount, 'savings' FROM savings_deposits WHERE status='confirmed'
        UNION ALL SELECT to_char(entry_date,'YYYY-MM'), amount, 'other' FROM treasury_entries WHERE kind='income' AND status='paid'),
      outs AS (
        SELECT to_char(paid_at,'YYYY-MM') m, amount, 'expense' src FROM treasury_entries WHERE kind='expense' AND status='paid'
        UNION ALL SELECT to_char(paid_at,'YYYY-MM'), amount, 'payout' FROM savings_payouts)
     SELECT m,
            SUM(CASE WHEN src='dues' THEN amount ELSE 0 END) AS dues,
            SUM(CASE WHEN src='shop' THEN amount ELSE 0 END) AS shop,
            SUM(CASE WHEN src='savings' THEN amount ELSE 0 END) AS savings,
            SUM(CASE WHEN src='other' THEN amount ELSE 0 END) AS other,
            SUM(CASE WHEN src='expense' THEN amount ELSE 0 END) AS expenses,
            SUM(CASE WHEN src='payout' THEN amount ELSE 0 END) AS payouts
       FROM (SELECT m, amount, src FROM ins UNION ALL SELECT m, amount, src FROM outs) x
      GROUP BY m ORDER BY m DESC LIMIT $1`,
    [months]
  );
  return rows.map((r) => ({ ...r, in: round2(r.dues + r.shop + r.savings + r.other), out: round2(r.expenses + r.payouts) }));
}

export async function getWithdrawals({ statuses = ['paid'], limit = 200 } = {}) {
  const { rows } = await query(
    `SELECT t.*, rq.full_name AS requester, au.full_name AS authoriser, au.role AS authoriser_role, pb.full_name AS payer
       FROM treasury_entries t
       LEFT JOIN users rq ON rq.id=t.requested_by LEFT JOIN users au ON au.id=t.authorised_by LEFT JOIN users pb ON pb.id=t.paid_by
      WHERE t.kind='expense' AND t.status = ANY($1::text[])
      ORDER BY COALESCE(t.paid_at, t.entry_date) DESC, t.id DESC LIMIT $2`,
    [statuses, limit]
  );
  return rows;
}

export async function getLastBankCheck() {
  const { rows } = await query(
    `SELECT b.*, u.full_name AS recorder FROM bank_checks b LEFT JOIN users u ON u.id=b.recorded_by ORDER BY b.as_of DESC, b.id DESC LIMIT 1`
  );
  return rows[0] || null;
}

export async function countAwaitingAuthorisation() {
  const { rows } = await query(`SELECT COUNT(*)::int AS n FROM treasury_entries WHERE kind='expense' AND status='pending'`);
  return rows[0].n;
}
