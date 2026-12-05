import { query } from './db';
import { getStanding } from './finance';
import { money } from './format';

const TZ = 'Africa/Lagos';

/** 'YYYY-MM-DDTHH:mm' typed in Nigeria time -> Date */
export function parseLagos(local) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local || '')) return null;
  const d = new Date(`${local}:00+01:00`);
  return isNaN(d) ? null : d;
}

/** Date -> 'YYYY-MM-DDTHH:mm' in Nigeria time (for datetime-local inputs) */
export function toLagosInput(d) {
  if (!d) return '';
  const t = new Date(new Date(d).getTime() + 3600e3); // WAT = UTC+1, no daylight saving
  return t.toISOString().slice(0, 16);
}

export function fmtDateTime(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', {
    timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

/** draft | upcoming | open | closed | declared */
export function phaseOf(e, now = new Date()) {
  if (e.status === 'draft') return 'draft';
  if (e.status === 'declared') return 'declared';
  if (e.closed_at || now >= new Date(e.ends_at)) return 'closed';
  if (now < new Date(e.starts_at)) return 'upcoming';
  return 'open';
}

export const PHASE_LABELS = {
  draft: 'Draft (not visible to members)',
  upcoming: 'Upcoming',
  open: 'Voting open',
  closed: 'Voting closed — results pending',
  declared: 'Results declared',
};

export function eligibilityText(e) {
  if (e.eligibility === 'up_to_date') return 'Only members with no outstanding dues or levies can vote.';
  if (e.eligibility === 'max_owing') return `Members owing more than ${money(e.max_owing)} cannot vote.`;
  return 'All verified members can vote.';
}

/** Checked at the moment of voting, so a member can clear their dues and then vote. */
export async function checkEligibility(e, userId) {
  if (e.eligibility === 'all') return { ok: true };
  const s = await getStanding(userId);
  const limit = e.eligibility === 'up_to_date' ? 0 : Number(e.max_owing || 0);
  if (s.outstanding <= limit) return { ok: true };
  return {
    ok: false,
    outstanding: s.outstanding,
    reason:
      e.eligibility === 'up_to_date'
        ? `You owe ${money(s.outstanding)}. Only members with no outstanding dues or levies can vote in this election.`
        : `You owe ${money(s.outstanding)}. Members owing more than ${money(e.max_owing)} cannot vote in this election.`,
  };
}

/** How many members could vote right now (for turnout %). */
export async function countEligible(e) {
  if (e.eligibility === 'all') {
    const { rows } = await query(`SELECT COUNT(*)::int AS n FROM users WHERE status='approved'`);
    return rows[0].n;
  }
  const limit = e.eligibility === 'up_to_date' ? 0 : Number(e.max_owing || 0);
  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM users u
      WHERE u.status='approved' AND
        COALESCE((SELECT SUM(c.amount) FROM charges c WHERE c.user_id=u.id AND NOT c.voided),0)
      - COALESCE((SELECT SUM(a.amount) FROM payment_allocations a JOIN charges c ON c.id=a.charge_id
                   WHERE c.user_id=u.id AND NOT c.voided),0) <= $1`,
    [limit]
  );
  return rows[0].n;
}

export async function getElection(id) {
  const { rows } = await query('SELECT * FROM elections WHERE id = $1', [id]);
  const e = rows[0];
  if (!e) return null;
  const { rows: positions } = await query(
    'SELECT * FROM election_positions WHERE election_id = $1 ORDER BY sort_order, id',
    [id]
  );
  const { rows: cands } = await query(
    `SELECT c.*, u.full_name, u.alumni_set, u.department
       FROM candidates c JOIN users u ON u.id = c.user_id
       JOIN election_positions p ON p.id = c.position_id
      WHERE p.election_id = $1 ORDER BY u.full_name`,
    [id]
  );
  for (const p of positions) p.candidates = cands.filter((c) => c.position_id === p.id);
  e.positions = positions;
  return e;
}

/** Tally per position with winner (or tie) worked out. */
export async function getResults(e) {
  const { rows: [b] } = await query('SELECT COUNT(*)::int AS n FROM ballots WHERE election_id = $1', [e.id]);
  const { rows: tallies } = await query(
    `SELECT position_id, candidate_id, COUNT(*)::int AS n FROM votes WHERE election_id = $1 GROUP BY 1, 2`,
    [e.id]
  );
  const ballots = b.n;
  const positions = e.positions.map((p) => {
    const count = (cid) => tallies.find((t) => t.position_id === p.id && t.candidate_id === cid)?.n || 0;
    const rows = p.candidates
      .filter((c) => !c.disqualified)
      .map((c) => ({ ...c, votes: count(c.id) }))
      .sort((a, z) => z.votes - a.votes || a.full_name.localeCompare(z.full_name));
    const abstained = count(null);
    const top = rows[0]?.votes || 0;
    const leaders = top > 0 ? rows.filter((r) => r.votes === top) : [];
    const valid = rows.reduce((s, r) => s + r.votes, 0);
    return {
      ...p,
      rows: rows.map((r) => ({ ...r, pct: valid ? Math.round((r.votes / valid) * 1000) / 10 : 0 })),
      abstained,
      valid,
      winner: leaders.length === 1 ? leaders[0] : null,
      tie: leaders.length > 1 ? leaders : null,
    };
  });
  return { ballots, positions };
}

export async function hasVoted(electionId, userId) {
  const { rows } = await query('SELECT cast_at FROM ballots WHERE election_id=$1 AND user_id=$2', [electionId, userId]);
  return rows[0]?.cast_at || null;
}

/** Published elections a member can currently vote in but hasn't (for sidebar/dashboard). */
export async function getOpenUnvoted(userId) {
  const { rows } = await query(
    `SELECT e.* FROM elections e
      WHERE e.status='published' AND e.closed_at IS NULL AND now() >= e.starts_at AND now() < e.ends_at
        AND NOT EXISTS (SELECT 1 FROM ballots b WHERE b.election_id=e.id AND b.user_id=$1)
      ORDER BY e.ends_at`,
    [userId]
  );
  return rows;
}

export const DEFAULT_POSITIONS = [
  'President',
  'Vice President',
  'Secretary',
  'Financial Secretary',
  'Treasurer',
  'Public Relations Officer (PRO)',
];
