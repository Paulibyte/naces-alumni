import { query } from './db';
import { round2, periodLabel } from './format';

export const SAVINGS_ROLES = ['fin_sec', 'treasurer', 'admin'];
export const isSavingsManager = (u) => u && SAVINGS_ROLES.includes(u.role);

/** Current month in Nigeria time, 'YYYY-MM' */
export function thisMonth(now = new Date()) {
  return new Date(now.getTime() + 3600e3).toISOString().slice(0, 7);
}

/** Number of months from a to b inclusive ('YYYY-MM'); 0 if b < a */
export function monthsBetween(a, b) {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return Math.max(0, (by - ay) * 12 + (bm - am) + 1);
}

export const minMonth = (a, b) => (a < b ? a : b);
export const maxMonth = (a, b) => (a > b ? a : b);
export const cycleRange = (c) => `${periodLabel(c.start_month)} – ${periodLabel(c.end_month)}`;

/** Can members still join, and from which month would they owe? */
export function joinTerms(c, now = new Date()) {
  const cur = thisMonth(now);
  if (c.status !== 'open' || cur > c.end_month) return { open: false, reason: 'This cycle has ended.' };
  if (cur <= c.start_month) return { open: true, startMonth: c.start_month };
  if (c.late_join === 'closed') return { open: false, reason: 'Joining closed when the cycle started.' };
  return { open: true, startMonth: c.late_join === 'catch_up' ? c.start_month : cur, late: true };
}

/**
 * A member's position in a cycle.
 *   expectedToDate = monthly × months from their start to this month (capped at the cycle end)
 *   arrears        = expectedToDate − confirmed (never below zero)
 *   targetTotal    = monthly × all their months in the cycle (what they'll have saved at payout if they keep up)
 */
export function position(c, m, confirmed, now = new Date()) {
  const cur = minMonth(thisMonth(now), c.end_month);
  const dueMonths = cur < m.start_month ? 0 : monthsBetween(m.start_month, cur);
  const expectedToDate = round2(m.monthly_amount * dueMonths);
  const totalMonths = monthsBetween(m.start_month, c.end_month);
  const targetTotal = round2(m.monthly_amount * totalMonths);
  return {
    dueMonths, totalMonths, expectedToDate, targetTotal,
    confirmed: round2(confirmed),
    arrears: round2(Math.max(0, expectedToDate - confirmed)),
    ahead: round2(Math.max(0, confirmed - expectedToDate)),
  };
}

export async function getCycle(id) {
  const { rows } = await query('SELECT * FROM savings_cycles WHERE id=$1', [id]);
  return rows[0] || null;
}

/** Every member in a cycle with their totals (for the managers' table and payout). */
export async function getCycleMembers(c) {
  const { rows } = await query(
    `SELECT sm.*, u.full_name, u.phone,
            COALESCE((SELECT SUM(amount) FROM savings_deposits d WHERE d.cycle_id=sm.cycle_id AND d.user_id=sm.user_id AND d.status='confirmed'),0) AS confirmed,
            COALESCE((SELECT SUM(amount) FROM savings_deposits d WHERE d.cycle_id=sm.cycle_id AND d.user_id=sm.user_id AND d.status='pending'),0) AS pending,
            p.amount AS paid_out, p.paid_at AS paid_out_at, p.reference AS payout_ref
       FROM savings_members sm JOIN users u ON u.id=sm.user_id
       LEFT JOIN savings_payouts p ON p.cycle_id=sm.cycle_id AND p.user_id=sm.user_id
      WHERE sm.cycle_id=$1 ORDER BY u.full_name`,
    [c.id]
  );
  return rows.map((r) => ({ ...r, pos: position(c, r, r.confirmed) }));
}

export async function countPendingDeposits() {
  const { rows } = await query(`SELECT COUNT(*)::int AS n FROM savings_deposits WHERE status='pending'`);
  return rows[0].n;
}
