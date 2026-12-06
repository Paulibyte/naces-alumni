'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { query, withTransaction, audit } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { saveSlip } from '@/lib/uploads';
import { SAVINGS_ROLES, getCycle, joinTerms, getCycleMembers } from '@/lib/savings';
import { money, round2 } from '@/lib/format';

const str = (v) => (v == null ? '' : String(v).trim());
const amountOf = (v) => {
  const n = round2(parseFloat(str(v).replace(/,/g, '')));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const isMonth = (m) => /^\d{4}-\d{2}$/.test(m || '');
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const today = () => new Date(Date.now() + 3600e3).toISOString().slice(0, 10);

function refresh(id) {
  ['/savings', '/savings/manage', '/treasury', '/dashboard'].forEach((p) => revalidatePath(p));
  if (id) revalidatePath(`/savings/manage/${id}`);
  revalidatePath('/', 'layout');
}

/* ---------------- Cycles (Fin Sec / Treasurer / Admin) ---------------- */

export async function createCycle(_prev, fd) {
  const user = await requireUser(SAVINGS_ROLES);
  const name = str(fd.get('name'));
  const description = str(fd.get('description')) || null;
  const start = str(fd.get('start_month'));
  const end = str(fd.get('end_month'));
  const payout = str(fd.get('payout_date'));
  const mode = str(fd.get('amount_mode')) === 'choose' ? 'choose' : 'fixed';
  const fixed = amountOf(fd.get('fixed_amount'));
  const min = amountOf(fd.get('min_amount'));
  const late = ['catch_up', 'from_join', 'closed'].includes(str(fd.get('late_join'))) ? str(fd.get('late_join')) : 'catch_up';
  const values = { name, description, start_month: start, end_month: end, payout_date: payout, amount_mode: mode, fixed_amount: str(fd.get('fixed_amount')), min_amount: str(fd.get('min_amount')), late_join: late };

  if (name.length < 3) return { error: 'Name the cycle, e.g. “2027 Savings”.', values };
  if (!isMonth(start) || !isMonth(end)) return { error: 'Choose the first and last contribution months.', values };
  if (end < start) return { error: 'The last month must be after the first.', values };
  if (!isDate(payout) || payout.slice(0, 7) < end) return { error: 'The payout date must be in or after the last contribution month.', values };
  if (mode === 'fixed' && !fixed) return { error: 'Enter the monthly amount everyone saves.', values };
  if (mode === 'choose' && !min) return { error: 'Enter the minimum monthly amount.', values };

  const { rows } = await query(
    `INSERT INTO savings_cycles (name, description, start_month, end_month, payout_date, amount_mode, fixed_amount, min_amount, late_join, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [name, description, start, end, payout, mode, mode === 'fixed' ? fixed : null, mode === 'choose' ? min : null, late, user.id]
  );
  await audit({ query }, user.id, 'savings.cycle.create', { cycle_id: rows[0].id, name, start, end, payout });
  refresh();
  redirect(`/savings/manage/${rows[0].id}?created=1`);
}

/* ---------------- Members ---------------- */

export async function joinCycle(_prev, fd) {
  const user = await requireUser();
  const c = await getCycle(Number(fd.get('cycle_id')));
  if (!c) return { error: 'Cycle not found.' };
  const t = joinTerms(c);
  if (!t.open) return { error: t.reason };
  let monthly = c.fixed_amount;
  if (c.amount_mode === 'choose') {
    monthly = amountOf(fd.get('monthly_amount'));
    if (!monthly || monthly < c.min_amount) return { error: `Choose a monthly amount of at least ${money(c.min_amount)}.` };
  }
  const { rowCount } = await query(
    `INSERT INTO savings_members (cycle_id, user_id, monthly_amount, start_month) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
    [c.id, user.id, monthly, t.startMonth]
  );
  if (!rowCount) return { error: 'You have already joined this cycle.' };
  await audit({ query }, user.id, 'savings.join', { cycle_id: c.id, monthly });
  refresh(c.id);
  return { ok: true };
}

export async function submitDeposit(_prev, fd) {
  const user = await requireUser();
  const cycleId = Number(fd.get('cycle_id'));
  const amount = amountOf(fd.get('amount'));
  const paidOn = str(fd.get('paid_on'));
  const reference = str(fd.get('reference')) || null;
  const c = await getCycle(cycleId);
  if (!c || c.status !== 'open') return { error: 'This cycle is closed.' };
  const { rows } = await query('SELECT 1 FROM savings_members WHERE cycle_id=$1 AND user_id=$2', [cycleId, user.id]);
  if (!rows.length) return { error: 'Join the cycle first.' };
  if (!amount) return { error: 'Enter the amount you paid.' };
  if (!isDate(paidOn) || paidOn > today()) return { error: 'Enter the date you paid.' };
  let slip;
  try {
    slip = await saveSlip(fd.get('slip'), user.id);
  } catch (e) {
    return { error: e.message };
  }
  await query(
    `INSERT INTO savings_deposits (cycle_id, user_id, amount, paid_on, reference, slip_path) VALUES ($1,$2,$3,$4,$5,$6)`,
    [cycleId, user.id, amount, paidOn, reference, slip]
  );
  await audit({ query }, user.id, 'savings.deposit.submit', { cycle_id: cycleId, amount });
  refresh(cycleId);
  return { ok: `${money(amount)} submitted. It counts once the Financial Secretary / Treasurer confirms it.`, at: Date.now() };
}

/* ---------------- Managers: deposits ---------------- */

async function reviewDeposit(fd, decision) {
  const user = await requireUser(SAVINGS_ROLES);
  const id = Number(fd.get('id'));
  const note = str(fd.get('review_note')) || null;
  const back = str(fd.get('back')) || '/savings/manage';
  if (decision === 'rejected' && !note) redirect(`${back}?error=${encodeURIComponent('Give the member a reason when rejecting.')}`);
  const { rows } = await query(
    `UPDATE savings_deposits SET status=$1, review_note=$2, reviewed_by=$3, reviewed_at=now() WHERE id=$4 AND status='pending' RETURNING cycle_id, amount`,
    [decision, note, user.id, id]
  );
  if (rows[0]) await audit({ query }, user.id, `savings.deposit.${decision}`, { deposit_id: id, amount: rows[0].amount, note });
  refresh(rows[0]?.cycle_id);
}
export async function confirmDeposit(fd) { return reviewDeposit(fd, 'confirmed'); }
export async function rejectDeposit(fd) { return reviewDeposit(fd, 'rejected'); }

export async function recordDeposit(_prev, fd) {
  const user = await requireUser(SAVINGS_ROLES);
  const cycleId = Number(fd.get('cycle_id'));
  const memberId = Number(fd.get('user_id'));
  const amount = amountOf(fd.get('amount'));
  const paidOn = str(fd.get('paid_on'));
  const method = str(fd.get('method')) || 'cash';
  if (!amount) return { error: 'Enter the amount received.' };
  if (!isDate(paidOn) || paidOn > today()) return { error: 'Enter the date received.' };
  const { rows } = await query('SELECT 1 FROM savings_members WHERE cycle_id=$1 AND user_id=$2', [cycleId, memberId]);
  if (!rows.length) return { error: 'Choose a member who has joined this cycle.' };
  await query(
    `INSERT INTO savings_deposits (cycle_id, user_id, amount, paid_on, method, status, reviewed_by, reviewed_at, recorded_by)
     VALUES ($1,$2,$3,$4,$5,'confirmed',$6,now(),$6)`,
    [cycleId, memberId, amount, paidOn, method, user.id]
  );
  await audit({ query }, user.id, 'savings.deposit.record', { cycle_id: cycleId, member_id: memberId, amount, method });
  refresh(cycleId);
  return { ok: `Recorded ${money(amount)}.`, at: Date.now() };
}

/* ---------------- Payout at the end of the cycle ---------------- */

export async function payOut(_prev, fd) {
  const user = await requireUser(SAVINGS_ROLES);
  const c = await getCycle(Number(fd.get('cycle_id')));
  const only = Number(fd.get('user_id')) || null; // one member, or everyone not yet paid
  const paidAt = str(fd.get('paid_at'));
  const reference = str(fd.get('reference')) || null;
  if (!c || c.status !== 'open') return { error: 'This cycle has already been paid out.' };
  if (today() < c.payout_date) return { error: `Payout opens on the payout date (${c.payout_date}).` };
  if (!isDate(paidAt) || paidAt > today()) return { error: 'Enter the payment date.' };
  const members = (await getCycleMembers(c)).filter((m) => m.paid_out == null && (!only || m.user_id === only));
  const blocked = members.filter((m) => m.pending > 0);
  if (blocked.length) return { error: `Confirm or reject pending deposits first (${blocked.map((m) => m.full_name).join(', ')}).` };
  if (!members.length) return { error: 'Nobody left to pay.' };

  const total = await withTransaction(async (db) => {
    let sum = 0;
    for (const m of members) {
      await db.query(
        `INSERT INTO savings_payouts (cycle_id, user_id, amount, paid_at, reference, paid_by) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
        [c.id, m.user_id, m.confirmed, paidAt, reference, user.id]
      );
      sum += Number(m.confirmed);
    }
    const { rows } = await db.query(
      `SELECT COUNT(*)::int AS n FROM savings_members sm WHERE sm.cycle_id=$1
         AND NOT EXISTS (SELECT 1 FROM savings_payouts p WHERE p.cycle_id=sm.cycle_id AND p.user_id=sm.user_id)`,
      [c.id]
    );
    if (rows[0].n === 0) await db.query(`UPDATE savings_cycles SET status='paid_out' WHERE id=$1`, [c.id]);
    await audit(db, user.id, 'savings.payout', { cycle_id: c.id, members: members.length, total: round2(sum), reference });
    return round2(sum);
  });
  refresh(c.id);
  return { ok: `Paid out ${money(total)} to ${members.length} member${members.length === 1 ? '' : 's'}.`, at: Date.now() };
}
