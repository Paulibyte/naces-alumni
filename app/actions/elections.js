'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { query, withTransaction, audit } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { saveImage, removeUpload, hasFile } from '@/lib/uploads';
import { getSettings } from '@/lib/settings';
import {
  parseLagos, phaseOf, getElection, getResults, checkEligibility, fmtDateTime,
} from '@/lib/elections';

const EC = ['electoral', 'admin'];
const str = (v) => (v == null ? '' : String(v).trim());

function refresh(id) {
  ['/elections', '/elections/manage', '/dashboard', '/news'].forEach((p) => revalidatePath(p));
  if (id) {
    revalidatePath(`/elections/${id}`);
    revalidatePath(`/elections/manage/${id}`);
  }
  revalidatePath('/', 'layout');
}

async function loadEditable(id) {
  const e = await getElection(id);
  if (!e) return { error: 'Election not found.' };
  const phase = phaseOf(e);
  if (!['draft', 'upcoming'].includes(phase))
    return { error: 'This election has started — positions and candidates can no longer be changed.', e };
  return { e, phase };
}

/* ---------------- Create / edit election ---------------- */

export async function saveElection(_prev, fd) {
  const user = await requireUser(EC);
  const id = Number(fd.get('id')) || null;
  const title = str(fd.get('title'));
  const description = str(fd.get('description')) || null;
  const startsRaw = str(fd.get('starts_at'));
  const endsRaw = str(fd.get('ends_at'));
  const starts = parseLagos(startsRaw);
  const ends = parseLagos(endsRaw);
  const eligibility = str(fd.get('eligibility'));
  const maxOwingRaw = str(fd.get('max_owing'));
  const maxOwing = maxOwingRaw ? Number(maxOwingRaw) : null;
  const liveResults = fd.get('live_results') === 'on';
  const values = { title, description, starts_at: startsRaw, ends_at: endsRaw, eligibility, max_owing: maxOwingRaw, live_results: liveResults };

  if (title.length < 3) return { error: 'Give the election a title.', values };
  if (!starts || !ends) return { error: 'Enter when voting opens and closes.', values };
  if (ends <= starts) return { error: 'Voting must close after it opens.', values };
  if (!['all', 'up_to_date', 'max_owing'].includes(eligibility)) return { error: 'Choose who can vote.', values };
  if (eligibility === 'max_owing' && !(maxOwing >= 0)) return { error: 'Enter the most a member may owe and still vote.', values };

  if (id) {
    const r = await loadEditable(id);
    if (r.error) return { error: r.error, values };
    if (r.phase !== 'draft' && ends <= new Date()) return { error: 'Closing time must be in the future.', values };
    await query(
      `UPDATE elections SET title=$1, description=$2, starts_at=$3, ends_at=$4, eligibility=$5, max_owing=$6, live_results=$7 WHERE id=$8`,
      [title, description, starts, ends, eligibility, eligibility === 'max_owing' ? maxOwing : null, liveResults, id]
    );
    await audit({ query }, user.id, 'election.update', { election_id: id, title });
    refresh(id);
    return { ok: 'Election details saved.' };
  }

  const newId = await withTransaction(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO elections (title, description, starts_at, ends_at, eligibility, max_owing, live_results, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [title, description, starts, ends, eligibility, eligibility === 'max_owing' ? maxOwing : null, liveResults, user.id]
    );
    if (fd.get('default_positions') === 'on') {
      for (const [i, t] of (await getSettings()).positions.entries()) {
        await db.query('INSERT INTO election_positions (election_id, title, sort_order) VALUES ($1,$2,$3)', [rows[0].id, t, i]);
      }
    }
    await audit(db, user.id, 'election.create', { election_id: rows[0].id, title });
    return rows[0].id;
  });
  refresh();
  redirect(`/elections/manage/${newId}`);
}

export async function deleteElection(fd) {
  const user = await requireUser(EC);
  const id = Number(fd.get('id'));
  const e = await getElection(id);
  if (!e || e.status !== 'draft') return;
  for (const p of e.positions) for (const c of p.candidates) await removeUpload(c.photo_path);
  await query('DELETE FROM elections WHERE id=$1', [id]);
  await audit({ query }, user.id, 'election.delete', { election_id: id, title: e.title });
  refresh();
  redirect('/elections/manage');
}

/* ---------------- Positions ---------------- */

export async function addPosition(_prev, fd) {
  const user = await requireUser(EC);
  const id = Number(fd.get('election_id'));
  const title = str(fd.get('title'));
  const r = await loadEditable(id);
  if (r.error) return { error: r.error };
  if (title.length < 2) return { error: 'Enter the position title.' };
  if (r.e.positions.some((p) => p.title.toLowerCase() === title.toLowerCase())) return { error: `${title} is already on this ballot.` };
  const order = r.e.positions.reduce((m, p) => Math.max(m, p.sort_order), -1) + 1;
  await query('INSERT INTO election_positions (election_id, title, sort_order) VALUES ($1,$2,$3)', [id, title, order]);
  await audit({ query }, user.id, 'election.position.add', { election_id: id, title });
  refresh(id);
  return { ok: `${title} added.`, at: Date.now() };
}

export async function removePosition(fd) {
  const user = await requireUser(EC);
  const pid = Number(fd.get('position_id'));
  const { rows } = await query('SELECT election_id, title FROM election_positions WHERE id=$1', [pid]);
  if (!rows[0]) return;
  const r = await loadEditable(rows[0].election_id);
  if (r.error) return;
  const pos = r.e.positions.find((p) => p.id === pid);
  for (const c of pos?.candidates || []) await removeUpload(c.photo_path);
  await query('DELETE FROM election_positions WHERE id=$1', [pid]);
  await audit({ query }, user.id, 'election.position.remove', { election_id: rows[0].election_id, title: rows[0].title });
  refresh(rows[0].election_id);
}

/* ---------------- Candidates ---------------- */

export async function addCandidate(_prev, fd) {
  const user = await requireUser(EC);
  const pid = Number(fd.get('position_id'));
  const memberId = Number(fd.get('user_id'));
  const manifesto = str(fd.get('manifesto')) || null;
  const photo = fd.get('photo');
  const { rows } = await query('SELECT election_id, title FROM election_positions WHERE id=$1', [pid]);
  if (!rows[0]) return { error: 'Choose a position.' };
  const r = await loadEditable(rows[0].election_id);
  if (r.error) return { error: r.error };
  const { rows: m } = await query(`SELECT full_name FROM users WHERE id=$1 AND status='approved'`, [memberId]);
  if (!m[0]) return { error: 'Choose a verified member.' };
  const already = r.e.positions.find((p) => p.candidates.some((c) => c.user_id === memberId));
  if (already) return { error: `${m[0].full_name} is already contesting for ${already.title}. A member can contest only one position.` };

  let photoPath = null;
  if (hasFile(photo)) {
    try {
      photoPath = await saveImage(photo, 'candidates');
    } catch (e) {
      return { error: e.message };
    }
  }
  await query('INSERT INTO candidates (position_id, user_id, manifesto, photo_path) VALUES ($1,$2,$3,$4)', [pid, memberId, manifesto, photoPath]);
  await audit({ query }, user.id, 'election.candidate.add', { election_id: rows[0].election_id, position: rows[0].title, member_id: memberId });
  refresh(rows[0].election_id);
  return { ok: `${m[0].full_name} added as a contestant for ${rows[0].title}.`, at: Date.now() };
}

export async function removeCandidate(fd) {
  const user = await requireUser(EC);
  const cid = Number(fd.get('candidate_id'));
  const { rows } = await query(
    `SELECT c.photo_path, p.election_id FROM candidates c JOIN election_positions p ON p.id=c.position_id WHERE c.id=$1`,
    [cid]
  );
  if (!rows[0]) return;
  const r = await loadEditable(rows[0].election_id);
  if (r.error) return;
  await removeUpload(rows[0].photo_path);
  await query('DELETE FROM candidates WHERE id=$1', [cid]);
  await audit({ query }, user.id, 'election.candidate.remove', { election_id: rows[0].election_id, candidate_id: cid });
  refresh(rows[0].election_id);
}

/** Allowed even during voting (e.g. a contestant steps down). Their votes are then left out of the count. */
export async function setDisqualified(fd) {
  const user = await requireUser(EC);
  const cid = Number(fd.get('candidate_id'));
  const disq = str(fd.get('disqualify')) === '1';
  const reason = str(fd.get('reason')) || null;
  const { rows } = await query(
    `SELECT p.election_id, e.status FROM candidates c JOIN election_positions p ON p.id=c.position_id
       JOIN elections e ON e.id=p.election_id WHERE c.id=$1`,
    [cid]
  );
  if (!rows[0] || rows[0].status === 'declared') return;
  if (disq && !reason) return;
  await query('UPDATE candidates SET disqualified=$1, disq_reason=$2 WHERE id=$3', [disq, disq ? reason : null, cid]);
  await audit({ query }, user.id, disq ? 'election.candidate.disqualify' : 'election.candidate.reinstate', { candidate_id: cid, reason });
  refresh(rows[0].election_id);
}
export async function disqualifyCandidate(fd) { fd.set('disqualify', '1'); return setDisqualified(fd); }
export async function reinstateCandidate(fd) { fd.set('disqualify', '0'); return setDisqualified(fd); }

/* ---------------- Publish / close / declare ---------------- */

export async function publishElection(fd) {
  const user = await requireUser(EC);
  const id = Number(fd.get('id'));
  const e = await getElection(id);
  if (!e || e.status !== 'draft') return;
  const problem =
    e.positions.length === 0
      ? 'Add at least one position before publishing.'
      : e.positions.find((p) => p.candidates.filter((c) => !c.disqualified).length === 0)
        ? `Every position needs at least one contestant (${e.positions.find((p) => p.candidates.filter((c) => !c.disqualified).length === 0).title} has none). Remove positions nobody is contesting.`
        : new Date(e.ends_at) <= new Date()
          ? 'The closing time has already passed. Change the dates first.'
          : null;
  if (problem) redirect(`/elections/manage/${id}?error=${encodeURIComponent(problem)}`);
  await query(`UPDATE elections SET status='published' WHERE id=$1`, [id]);
  await audit({ query }, user.id, 'election.publish', { election_id: id });
  refresh(id);
}

export async function unpublishElection(fd) {
  const user = await requireUser(EC);
  const id = Number(fd.get('id'));
  const e = await getElection(id);
  if (!e || phaseOf(e) !== 'upcoming') return; // can only pull back before voting opens
  await query(`UPDATE elections SET status='draft' WHERE id=$1`, [id]);
  await audit({ query }, user.id, 'election.unpublish', { election_id: id });
  refresh(id);
}

export async function closeElection(fd) {
  const user = await requireUser(EC);
  const id = Number(fd.get('id'));
  const e = await getElection(id);
  if (!e || phaseOf(e) !== 'open') return;
  await query('UPDATE elections SET closed_at=now() WHERE id=$1', [id]);
  await audit({ query }, user.id, 'election.close_early', { election_id: id });
  refresh(id);
}

export async function declareResults(fd) {
  const user = await requireUser(EC);
  const id = Number(fd.get('id'));
  const announce = fd.get('announce') === 'on';
  const e = await getElection(id);
  if (!e || phaseOf(e) !== 'closed') return;
  const res = await getResults(e);

  await withTransaction(async (db) => {
    await db.query(`UPDATE elections SET status='declared', declared_at=now() WHERE id=$1`, [id]);
    if (announce) {
      const lines = res.positions.map((p) =>
        p.winner
          ? `${p.title}: ${p.winner.full_name} (${p.winner.votes} vote${p.winner.votes === 1 ? '' : 's'})`
          : p.tie
            ? `${p.title}: tie between ${p.tie.map((t) => t.full_name).join(' and ')} — the Electoral Committee will announce how this is resolved`
            : `${p.title}: no valid votes`
      );
      const body =
        `The Electoral Committee hereby declares the results of the ${e.title}.\n\n` +
        lines.join('\n') +
        `\n\n${res.ballots} member${res.ballots === 1 ? '' : 's'} voted. Voting closed ${fmtDateTime(e.closed_at || e.ends_at)}.\n\n` +
        `Full results are on the Elections page. Congratulations to the winners, and thank you to every member who took part.`;
      const { rows } = await db.query(
        `INSERT INTO posts (kind, title, body, priority, pinned, status, published_at, author_id)
         VALUES ('announcement', $1, $2, 'urgent', true, 'published', now(), $3) RETURNING id`,
        [`Election results: ${e.title}`, body, user.id]
      );
      await db.query('INSERT INTO post_reads (post_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [rows[0].id, user.id]);
    }
    await audit(db, user.id, 'election.declare', {
      election_id: id,
      ballots: res.ballots,
      winners: res.positions.map((p) => ({ position: p.title, winner: p.winner?.full_name || null, tie: !!p.tie })),
    });
  });
  refresh(id);
}

/* ---------------- Voting ---------------- */

export async function castBallot(_prev, fd) {
  const user = await requireUser();
  const id = Number(fd.get('election_id'));
  const e = await getElection(id);
  if (!e || phaseOf(e) !== 'open') return { error: 'Voting is not open for this election.' };
  const elig = await checkEligibility(e, user.id);
  if (!elig.ok) return { error: elig.reason };

  const picks = [];
  for (const p of e.positions) {
    const v = str(fd.get(`pos_${p.id}`));
    if (!v) return { error: `Make a choice for ${p.title} (you can choose “Abstain”).` };
    if (v === 'abstain') {
      picks.push([p.id, null]);
      continue;
    }
    const c = p.candidates.find((x) => x.id === Number(v) && !x.disqualified);
    if (!c) return { error: `Invalid choice for ${p.title}. Refresh the page and try again.` };
    picks.push([p.id, c.id]);
  }

  const ok = await withTransaction(async (db) => {
    const { rowCount } = await db.query(
      'INSERT INTO ballots (election_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
      [id, user.id]
    );
    if (!rowCount) return false; // already voted (e.g. double-click or second device)
    for (const [pid, cid] of picks) {
      await db.query('INSERT INTO votes (election_id, position_id, candidate_id) VALUES ($1,$2,$3)', [id, pid, cid]);
    }
    return true;
  });
  if (!ok) return { error: 'You have already voted in this election.' };
  await audit({ query }, user.id, 'election.voted', { election_id: id }); // records THAT they voted, never how
  refresh(id);
  redirect(`/elections/${id}?voted=1`);
}
