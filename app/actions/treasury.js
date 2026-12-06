'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { query, withTransaction, audit } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { saveProof, removeUpload, hasFile } from '@/lib/uploads';
import { TREASURY_ROLES, AUTHORISER_ROLES, getBalance } from '@/lib/treasury';
import { money, round2 } from '@/lib/format';

const str = (v) => (v == null ? '' : String(v).trim());
const amountOf = (v) => {
  const n = round2(parseFloat(str(v).replace(/,/g, '')));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const today = () => new Date(Date.now() + 3600e3).toISOString().slice(0, 10);

function refresh() {
  ['/treasury', '/treasury/manage', '/dashboard'].forEach((p) => revalidatePath(p));
  revalidatePath('/', 'layout');
}

export async function setOpeningBalance(_prev, fd) {
  const user = await requireUser(TREASURY_ROLES);
  const amount = round2(parseFloat(str(fd.get('amount')).replace(/,/g, '')));
  const date = str(fd.get('entry_date'));
  if (!(amount >= 0) || !Number.isFinite(amount)) return { error: 'Enter the amount (₦0 or more).' };
  if (!isDate(date)) return { error: 'Enter the date of that balance.' };
  await withTransaction(async (db) => {
    await db.query(`DELETE FROM treasury_entries WHERE kind='opening'`);
    if (amount > 0) {
      await db.query(
        `INSERT INTO treasury_entries (kind, amount, purpose, entry_date, status, requested_by) VALUES ('opening',$1,'Balance when the app started',$2,'paid',$3)`,
        [amount, date, user.id]
      );
    }
    await audit(db, user.id, 'treasury.opening', { amount, date });
  });
  refresh();
  return { ok: `Opening balance set to ${money(amount)}.` };
}

export async function recordIncome(_prev, fd) {
  const user = await requireUser(TREASURY_ROLES);
  const amount = amountOf(fd.get('amount'));
  const date = str(fd.get('entry_date'));
  const purpose = str(fd.get('purpose'));
  if (!amount) return { error: 'Enter the amount received.' };
  if (!isDate(date) || date > today()) return { error: 'Enter the date it was received.' };
  if (purpose.length < 3) return { error: 'Say what the money is (e.g. “Bank interest”, “Donation from Engr. X”).' };
  await query(
    `INSERT INTO treasury_entries (kind, amount, purpose, entry_date, status, requested_by, paid_by, paid_at) VALUES ('income',$1,$2,$3,'paid',$4,$4,$3)`,
    [amount, purpose, date, user.id]
  );
  await audit({ query }, user.id, 'treasury.income', { amount, purpose });
  refresh();
  return { ok: `Recorded ${money(amount)} received.`, at: Date.now() };
}

/* ---------------- Withdrawals: request → authorise → pay ---------------- */

export async function requestWithdrawal(_prev, fd) {
  const user = await requireUser(TREASURY_ROLES);
  const amount = amountOf(fd.get('amount'));
  const purpose = str(fd.get('purpose'));
  const payee = str(fd.get('payee'));
  const date = str(fd.get('entry_date')) || today();
  if (!amount) return { error: 'Enter the amount to withdraw.' };
  if (purpose.length < 5) return { error: 'Describe the purpose clearly — every member will see it.' };
  if (payee.length < 2) return { error: 'Who is being paid?' };
  if (!isDate(date)) return { error: 'Invalid date.' };
  const { rows } = await query(
    `INSERT INTO treasury_entries (kind, amount, purpose, payee, entry_date, status, requested_by) VALUES ('expense',$1,$2,$3,$4,'pending',$5) RETURNING id`,
    [amount, purpose, payee, date, user.id]
  );
  await audit({ query }, user.id, 'treasury.withdrawal.request', { entry_id: rows[0].id, amount, purpose, payee });
  refresh();
  return { ok: `Withdrawal of ${money(amount)} sent for authorisation.`, at: Date.now() };
}

async function authDecision(fd, approve) {
  const user = await requireUser(AUTHORISER_ROLES);
  const id = Number(fd.get('id'));
  const note = str(fd.get('auth_note')) || null;
  const back = (msg) => redirect(`/treasury/manage?error=${encodeURIComponent(msg)}`);
  const { rows } = await query(`SELECT * FROM treasury_entries WHERE id=$1 AND kind='expense'`, [id]);
  const e = rows[0];
  if (!e || e.status !== 'pending') return;
  if (e.requested_by === user.id) back('You requested this withdrawal, so another authoriser (President or Administrator) must approve it.');
  if (!approve && !note) back('Give a reason when rejecting a withdrawal.');
  if (approve) {
    const b = await getBalance();
    const committed = await query(`SELECT COALESCE(SUM(amount),0) AS n FROM treasury_entries WHERE kind='expense' AND status='approved'`);
    const free = round2(b.associationFunds - committed.rows[0].n);
    if (e.amount > free)
      back(`Not enough association funds: ${money(free)} available after other approved withdrawals. Members' savings (${money(b.savingsHeld)}) cannot be used.`);
  }
  await query(
    `UPDATE treasury_entries SET status=$1, authorised_by=$2, authorised_at=now(), auth_note=$3 WHERE id=$4 AND status='pending'`,
    [approve ? 'approved' : 'rejected', user.id, note, id]
  );
  await audit({ query }, user.id, approve ? 'treasury.withdrawal.authorise' : 'treasury.withdrawal.reject', { entry_id: id, amount: e.amount, note });
  refresh();
}
export async function authoriseWithdrawal(fd) { return authDecision(fd, true); }
export async function rejectWithdrawal(fd) { return authDecision(fd, false); }

export async function markWithdrawalPaid(_prev, fd) {
  const user = await requireUser(TREASURY_ROLES);
  const id = Number(fd.get('id'));
  const paidAt = str(fd.get('paid_at'));
  const reference = str(fd.get('reference')) || null;
  if (!isDate(paidAt) || paidAt > today()) return { error: 'Enter the date the money left the account.' };
  const { rows } = await query(`SELECT * FROM treasury_entries WHERE id=$1 AND kind='expense'`, [id]);
  if (!rows[0] || rows[0].status !== 'approved') return { error: 'Only authorised withdrawals can be marked paid.' };
  let receipt;
  try {
    receipt = await saveProof(fd.get('receipt'), 'receipts', 'Receipt / transfer proof');
  } catch (e) {
    return { error: e.message };
  }
  await query(
    `UPDATE treasury_entries SET status='paid', paid_by=$1, paid_at=$2, reference=$3, receipt_path=$4 WHERE id=$5 AND status='approved'`,
    [user.id, paidAt, reference, receipt, id]
  );
  await audit({ query }, user.id, 'treasury.withdrawal.paid', { entry_id: id, amount: rows[0].amount, reference });
  refresh();
  return { ok: true };
}

export async function cancelWithdrawal(fd) {
  const user = await requireUser([...TREASURY_ROLES, ...AUTHORISER_ROLES]);
  const id = Number(fd.get('id'));
  const { rowCount } = await query(
    `UPDATE treasury_entries SET status='cancelled' WHERE id=$1 AND kind='expense' AND status IN ('pending','approved')`,
    [id]
  );
  if (rowCount) await audit({ query }, user.id, 'treasury.withdrawal.cancel', { entry_id: id });
  refresh();
}

/* ---------------- Bank statement check ---------------- */

export async function recordBankCheck(_prev, fd) {
  const user = await requireUser(TREASURY_ROLES);
  const asOf = str(fd.get('as_of'));
  const bank = round2(parseFloat(str(fd.get('bank_balance')).replace(/,/g, '')));
  const note = str(fd.get('note')) || null;
  if (!isDate(asOf) || asOf > today()) return { error: 'Enter the statement date.' };
  if (!Number.isFinite(bank)) return { error: 'Enter the balance shown on the bank statement.' };
  let statement = null;
  if (hasFile(fd.get('statement'))) {
    try {
      statement = await saveProof(fd.get('statement'), 'statements', 'Statement');
    } catch (e) {
      return { error: e.message };
    }
  }
  const b = await getBalance();
  await query(
    `INSERT INTO bank_checks (as_of, bank_balance, app_balance, note, statement_path, recorded_by) VALUES ($1,$2,$3,$4,$5,$6)`,
    [asOf, bank, b.balance, note, statement, user.id]
  );
  await audit({ query }, user.id, 'treasury.bank_check', { as_of: asOf, bank, app: b.balance });
  refresh();
  const diff = round2(bank - b.balance);
  return { ok: diff === 0 ? 'Recorded — the bank and the app agree.' : `Recorded. Difference of ${money(Math.abs(diff))} (${diff > 0 ? 'bank shows more' : 'bank shows less'}). Members will see this until it's explained.` };
}

export async function deleteBankCheck(fd) {
  const user = await requireUser(['admin']);
  const id = Number(fd.get('id'));
  const { rows } = await query('DELETE FROM bank_checks WHERE id=$1 RETURNING statement_path', [id]);
  if (rows[0]?.statement_path) await removeUpload(rows[0].statement_path);
  if (rows[0]) await audit({ query }, user.id, 'treasury.bank_check.delete', { id });
  refresh();
}
