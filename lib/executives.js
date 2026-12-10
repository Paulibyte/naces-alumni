import { query } from './db';

export const EXEC_MANAGERS = ['admin', 'secretary'];

// Usual order of offices, so a new list comes out sensibly sorted (the Admin can still reorder).
const RANKS = [
  [/^(national |general )?president\b|^chairman\b|^chairperson\b/, 10],
  [/vice[- ]?(president|chair)/, 20],
  [/^(general |national )?secretary( general)?$|^secretary$/, 30],
  [/assistant (general )?secretary|asst\.? secretary/, 40],
  [/financial secretary|fin\.? ?sec/, 50],
  [/treasurer/, 60],
  [/publicity|p\.?r\.?o\b|public relations/, 70],
  [/welfare/, 80],
  [/social|sports|organi[sz]ing/, 90],
  [/legal|adviser|advisor/, 95],
  [/provost|chaplain/, 98],
  [/auditor/, 99],
  [/ex[- ]?officio|member/, 110],
];
export function rankFor(title) {
  const t = String(title || '').toLowerCase().trim();
  for (const [re, n] of RANKS) if (re.test(t)) return n;
  return 100;
}

export const SUGGESTED_TITLES = [
  'President', 'Vice President', 'Secretary', 'Assistant Secretary', 'Financial Secretary', 'Treasurer',
  'Publicity Secretary (PRO)', 'Welfare Officer', 'Social Director', 'Legal Adviser', 'Auditor', 'Provost', 'Ex-officio',
];
export const SUGGESTED_BODIES = ['Executive Council', 'Board of Trustees', 'Electoral Committee', 'Welfare Committee', 'Past Presidents'];

const COLS = `a.id, a.user_id, a.title, a.body, a.sort_order, a.term_start, a.term_end, a.message, a.show_contact,
              a.election_id, a.ended_at, a.created_at,
              u.full_name, u.alumni_set, u.occupation, u.location, u.photo_thumb, u.photo_path, u.phone, u.email,
              u.in_directory, u.status`;

/** Current officers, grouped by body (Executive Council first). */
export async function getCurrentExcos() {
  const { rows } = await query(
    `SELECT ${COLS} FROM exco_appointments a JOIN users u ON u.id = a.user_id
      WHERE a.ended_at IS NULL
      ORDER BY (a.body <> 'Executive Council'), a.body, a.sort_order, a.id`
  );
  return groupByBody(rows);
}

/** Past officers, newest terms first. */
export async function getPastExcos() {
  const { rows } = await query(
    `SELECT ${COLS} FROM exco_appointments a JOIN users u ON u.id = a.user_id
      WHERE a.ended_at IS NOT NULL
      ORDER BY COALESCE(a.term_start, a.created_at::date) DESC, a.body, a.sort_order, a.id`
  );
  // group by term (start year – end year)
  const terms = new Map();
  for (const r of rows) {
    const from = r.term_start ? new Date(r.term_start).getFullYear() : null;
    const to = (r.term_end ? new Date(r.term_end) : new Date(r.ended_at)).getFullYear();
    const label = from ? (from === to ? String(from) : `${from} – ${to}`) : `Until ${to}`;
    if (!terms.has(label)) terms.set(label, []);
    terms.get(label).push(r);
  }
  return [...terms.entries()].map(([label, list]) => ({ label, list }));
}

export async function getAppointment(id) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const { rows: [a] } = await query(`SELECT ${COLS} FROM exco_appointments a JOIN users u ON u.id = a.user_id WHERE a.id = $1`, [id]);
  return a || null;
}

/** Offices a member holds now (shown as badges on their profile). */
export async function getOfficesOf(userId) {
  const { rows } = await query(
    `SELECT id, title, body FROM exco_appointments WHERE user_id = $1 AND ended_at IS NULL ORDER BY sort_order`, [userId]
  );
  return rows;
}

function groupByBody(rows) {
  const bodies = new Map();
  for (const r of rows) {
    if (!bodies.has(r.body)) bodies.set(r.body, []);
    bodies.get(r.body).push(r);
  }
  return [...bodies.entries()].map(([body, list]) => ({ body, list }));
}

export const fmtTerm = (a) => {
  const y = (d) => new Date(d).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  if (a.term_start && a.term_end) return `${y(a.term_start)} – ${y(a.term_end)}`;
  if (a.term_start) return `Since ${y(a.term_start)}`;
  if (a.term_end) return `Until ${y(a.term_end)}`;
  return '';
};
