'use server';
import { revalidatePath } from 'next/cache';
import { query, audit, withTransaction } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { EXEC_MANAGERS, rankFor } from '@/lib/executives';
import { getElection, getResults } from '@/lib/elections';

const str = (v) => (v == null ? '' : String(v).trim());
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function refresh() {
  revalidatePath('/executives');
  revalidatePath('/executives/manage');
  revalidatePath('/members');
}

/** Add an officer, or edit one (id given). */
export async function saveAppointment(_prev, fd) {
  const admin = await requireUser(EXEC_MANAGERS);
  const id = Number(fd.get('id')) || null;
  const v = {
    user_id: Number(fd.get('user_id')) || 0,
    title: str(fd.get('title')).replace(/\s+/g, ' '),
    body: str(fd.get('body')).replace(/\s+/g, ' ') || 'Executive Council',
    term_start: str(fd.get('term_start')),
    term_end: str(fd.get('term_end')),
    message: str(fd.get('message')).replace(/\r\n/g, '\n'),
    show_contact: fd.get('show_contact') === 'on',
  };
  if (!v.user_id) return { error: 'Choose the member who holds this position.', values: v };
  if (v.title.length < 2 || v.title.length > 80) return { error: 'Enter the position (e.g. President).', values: v };
  if (v.body.length > 80) return { error: 'The group name is too long.', values: v };
  if ((v.term_start && !DATE.test(v.term_start)) || (v.term_end && !DATE.test(v.term_end))) return { error: 'Check the term dates.', values: v };
  if (v.term_start && v.term_end && v.term_end < v.term_start) return { error: 'The term cannot end before it starts.', values: v };
  if (v.message.length > 1500) return { error: 'The message is too long (1,500 characters max).', values: v };
  const { rows: [m] } = await query(`SELECT full_name FROM users WHERE id = $1 AND status = 'approved'`, [v.user_id]);
  if (!m) return { error: 'That member was not found or is not approved.', values: v };
  const { rows: dup } = await query(
    `SELECT id FROM exco_appointments WHERE user_id = $1 AND lower(title) = lower($2) AND lower(body) = lower($3)
        AND ended_at IS NULL AND id <> COALESCE($4, 0)`,
    [v.user_id, v.title, v.body, id]
  );
  if (dup.length) return { error: `${m.full_name} is already listed as ${v.title}.`, values: v };
  const params = [v.user_id, v.title, v.body, v.term_start || null, v.term_end || null, v.message || null, v.show_contact];
  if (id) {
    const r = await query(
      `UPDATE exco_appointments SET user_id=$1, title=$2, body=$3, term_start=$4, term_end=$5, message=$6, show_contact=$7
        WHERE id=$8`, [...params, id]
    );
    if (!r.rowCount) return { error: 'That entry no longer exists.', values: v };
  } else {
    await query(
      `INSERT INTO exco_appointments (user_id, title, body, term_start, term_end, message, show_contact, sort_order, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [...params, rankFor(v.title), admin.id]
    );
  }
  await audit({ query }, admin.id, id ? 'exco.edit' : 'exco.add', { appointment_id: id, member_id: v.user_id, title: v.title, body: v.body });
  refresh();
  return { ok: true, at: Date.now(), message: `${m.full_name} — ${v.title} ${id ? 'updated' : 'added'}.` };
}

/** Term over: moves the officer to "Past executives". */
export async function endTerm(fd) {
  const admin = await requireUser(EXEC_MANAGERS);
  const id = Number(fd.get('id'));
  const r = await query(
    `UPDATE exco_appointments SET ended_at = now(), term_end = COALESCE(term_end, CURRENT_DATE)
      WHERE id = $1 AND ended_at IS NULL RETURNING user_id, title`, [id || 0]
  );
  if (r.rowCount) await audit({ query }, admin.id, 'exco.end_term', { appointment_id: id, ...r.rows[0] });
  refresh();
}

/** Put a past officer back in the current list (e.g. ended by mistake). */
export async function restoreTerm(fd) {
  const admin = await requireUser(EXEC_MANAGERS);
  const id = Number(fd.get('id'));
  const r = await query('UPDATE exco_appointments SET ended_at = NULL WHERE id = $1 AND ended_at IS NOT NULL', [id || 0]);
  if (r.rowCount) await audit({ query }, admin.id, 'exco.restore', { appointment_id: id });
  refresh();
}

export async function deleteAppointment(fd) {
  const admin = await requireUser(EXEC_MANAGERS);
  const id = Number(fd.get('id'));
  const r = await query('DELETE FROM exco_appointments WHERE id = $1 RETURNING user_id, title, body', [id || 0]);
  if (r.rowCount) await audit({ query }, admin.id, 'exco.delete', { appointment_id: id, ...r.rows[0] });
  refresh();
}

/** Move an officer up or down within their group. */
export async function moveAppointment(fd) {
  await requireUser(EXEC_MANAGERS);
  const id = Number(fd.get('id'));
  const dir = str(fd.get('dir')) === 'up' ? -1 : 1;
  await withTransaction(async (db) => {
    const { rows: [a] } = await db.query('SELECT body FROM exco_appointments WHERE id = $1 AND ended_at IS NULL', [id || 0]);
    if (!a) return;
    const { rows: list } = await db.query(
      'SELECT id FROM exco_appointments WHERE body = $1 AND ended_at IS NULL ORDER BY sort_order, id FOR UPDATE', [a.body]
    );
    const i = list.findIndex((x) => x.id === id), j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    for (let k = 0; k < list.length; k++) await db.query('UPDATE exco_appointments SET sort_order = $1 WHERE id = $2', [(k + 1) * 10, list[k].id]);
  });
  refresh();
}

/** Fill the list from a declared election: each winner replaces whoever held that position. */
export async function importFromElection(_prev, fd) {
  const admin = await requireUser(EXEC_MANAGERS);
  const electionId = Number(fd.get('election_id'));
  const body = str(fd.get('body')) || 'Executive Council';
  const termEnd = str(fd.get('term_end'));
  if (termEnd && !DATE.test(termEnd)) return { error: 'Check the end-of-term date.' };
  const e = await getElection(electionId);
  if (!e || e.status !== 'declared') return { error: 'Choose an election whose results have been declared.' };
  const { positions } = await getResults(e);
  const added = [], skipped = [];
  let ended = 0;
  await withTransaction(async (db) => {
    const start = e.declared_at ? new Date(e.declared_at).toISOString().slice(0, 10) : null;
    for (const p of positions) {
      if (!p.winner) { skipped.push(`${p.title} (${p.tie ? 'tie' : 'no votes'})`); continue; }
      const { rows: [already] } = await db.query(
        `SELECT 1 FROM exco_appointments WHERE election_id = $1 AND lower(title) = lower($2) AND user_id = $3`,
        [e.id, p.title, p.winner.user_id]
      );
      if (already) { skipped.push(`${p.title} (already added)`); continue; }
      const r = await db.query(
        `UPDATE exco_appointments SET ended_at = now(), term_end = COALESCE(term_end, $3::date, CURRENT_DATE)
          WHERE lower(title) = lower($1) AND lower(body) = lower($2) AND ended_at IS NULL`,
        [p.title, body, start]
      );
      ended += r.rowCount;
      await db.query(
        `INSERT INTO exco_appointments (user_id, title, body, term_start, term_end, sort_order, election_id, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [p.winner.user_id, p.title, body, start, termEnd || null, rankFor(p.title), e.id, admin.id]
      );
      added.push(`${p.title}: ${p.winner.full_name}`);
    }
    await audit(db, admin.id, 'exco.from_election', { election_id: e.id, added: added.length, ended, skipped: skipped.length });
  });
  refresh();
  return { ok: true, at: Date.now(), added, skipped, ended };
}
