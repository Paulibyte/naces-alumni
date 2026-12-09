// Reads a member list (CSV or Excel) the way associations actually keep it:
// title rows on top, a header row with NAMES, amount columns (AMOUNT I, AMOUNT II…), a TOTAL column,
// a "TOTAL CASH" row, and sometimes a second list further down with its own header (e.g. NAMES | CREDIT).
import ExcelJS from 'exceljs';
import { query } from './db';
import { round2 } from './format';

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const low = (s) => norm(s).toLowerCase();

export { nameKey, phoneKey, titleCase } from './names';
import { nameKey, phoneKey, titleCase } from './names';

/** "24,100" / "₦24,100.00" / 24100 → 24100. Blank or "-" → 0. Anything else → NaN. */
export function money(v) {
  if (typeof v === 'number') return round2(v);
  const s = norm(v).replace(/[₦,\s]|ngn|naira/gi, '');
  if (!s || s === '-' || s === '—') return 0;
  return /^-?\d+(\.\d+)?$/.test(s) ? round2(Number(s)) : NaN;
}

/** Very small CSV reader: commas/semicolons/tabs, quotes ("Okafor, Chidi"). */
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',' || c === ';' || c === '\t') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

function cellValue(v) {
  if (v == null) return '';
  if (typeof v === 'object') {
    if ('result' in v) return cellValue(v.result);            // formula → its computed value
    if (v.richText) return v.richText.map((t) => t.text).join('');
    if (v.text) return String(v.text);                       // hyperlink
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return '';
  }
  return v;
}

/** First worksheet of an .xlsx file → rows of cell values (numbers stay numbers). */
export async function readXlsx(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets.find((w) => w.state !== 'hidden' && w.actualRowCount > 0) || wb.worksheets[0];
  if (!ws) return [];
  const rows = [];
  ws.eachRow({ includeEmpty: false }, (r) => {
    const out = [];
    r.eachCell({ includeEmpty: true }, (c, col) => { out[col - 1] = cellValue(c.value); });
    for (let i = 0; i < out.length; i++) if (out[i] === undefined) out[i] = '';
    if (out.some((x) => norm(x))) rows.push(out);
  });
  return rows;
}

const H = {
  name: ['name', 'names', 'full name', 'full_name', 'fullname', 'member', 'member name', 'members', 'name of member', 'names of members'],
  email: ['email', 'e-mail', 'email address', 'e-mail address'],
  phone: ['phone', 'phone number', 'phone no', 'mobile', 'whatsapp', 'telephone', 'gsm', 'tel'],
  group: ['group', 'set', 'class', 'chapter', 'branch'],
  department: ['department', 'dept', 'course', 'town'],
  idno: ['matric', 'matric no', 'matric number', 'reg no', 'id number', 'membership number', 'membership no', 'idno'],
};
const isTotal = (h) => /\btotal\b/.test(h);
const isCredit = (h) => /\b(credit|advance|overpaid|overpayment|paid ahead|surplus)\b/.test(h);
const isAmount = (h) => /\b(amount|debt|dues|due|levy|levies|arrears?|owed|owing|balance|outstanding|fine|fines|contribution)\b/.test(h) || /^amount\s*[ivx\d]+$/.test(h);
const isSerial = (h) => /^(s\/?n|sn|no|no\.|#|serial|s\.n)$/.test(h);

/** Looks at a row and, if it is a header row, says what each column holds. */
function headerOf(row, cfg) {
  const h = row.map((c) => low(c).replace(/[:.]$/, ''));
  const nameCol = h.findIndex((x) => H.name.includes(x));
  if (nameCol < 0) return null;
  const col = { name: nameCol, amounts: [], total: -1, credit: -1 };
  for (const key of ['email', 'phone', 'group', 'department', 'idno']) {
    col[key] = h.findIndex((x) => H[key].includes(x) || (key === 'group' && cfg.group_label && x === low(cfg.group_label))
      || (key === 'department' && cfg.dept_label && x === low(cfg.dept_label)) || (key === 'idno' && cfg.idno_label && x === low(cfg.idno_label)));
  }
  h.forEach((x, i) => {
    if (!x || i === nameCol || isSerial(x) || Object.values(col).includes(i)) return;
    if (isTotal(x)) { if (col.total < 0) col.total = i; }
    else if (isCredit(x)) { if (col.credit < 0) col.credit = i; }
    else if (isAmount(x)) col.amounts.push({ index: i, header: norm(row[i]) });
  });
  return col;
}

/**
 * Turns raw sheet rows into members. Returns { sections, members, problems }.
 * Each member: { line, section, name, email, phone, group, department, idno, amounts: [{key, amount}], credit, sheetTotal }
 */
export function readMemberSheet(rows, cfg) {
  const members = [], problems = [], sections = [], intro = [];
  let col = null, sec = null;
  rows.forEach((row, i) => {
    const line = i + 1;
    const head = headerOf(row, cfg);
    if (!head && !col) intro.push(row.map(norm).filter(Boolean).join(' '));
    if (head) {
      // the line just above a header is often its title ("DATE MEMBERS AS OF 05/09/2026") — not a member
      const prev = i > 0 ? rows[i - 1].map(norm).filter(Boolean) : [];
      const title = prev.length === 1 && !headerOf(rows[i - 1], cfg) ? prev[0] : '';
      const last = members[members.length - 1];
      if (title && last && last.line === line - 1 && !last.amounts.length && !last.credit && !last.email && !last.phone) members.pop();
      col = head;
      sec = { index: sections.length, line, title, amounts: head.amounts.map((a) => ({ ...a, key: `${sections.length}:${a.index}` })), hasCredit: head.credit >= 0, hasTotal: head.total >= 0 };
      sections.push(sec);
      return;
    }
    if (!col) return; // title rows before the first header
    const name = norm(row[col.name]);
    if (!name) return;
    if (/^(grand\s+)?total\b|^sub-?total\b|^total cash\b/i.test(name)) return; // summary rows
    if (/^[\d\s.,₦-]+$/.test(name)) return;
    if (/\bas (of|at)\b|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/i.test(name)) return; // a title or date line, not a name
    const get = (k) => (col[k] >= 0 ? norm(row[col[k]]) : '');
    const m = {
      line, section: sec.index, name, email: get('email').toLowerCase(), phone: get('phone'),
      group: get('group'), department: get('department'), idno: get('idno'),
      amounts: [], credit: 0, sheetTotal: null, warnings: [],
    };
    for (const a of sec.amounts) {
      const v = money(row[a.index]);
      if (Number.isNaN(v) || v < 0) { m.warnings.push(`“${norm(row[a.index])}” under ${a.header} is not an amount — counted as 0.`); continue; }
      if (v > 0) m.amounts.push({ key: a.key, amount: v });
    }
    if (col.credit >= 0) {
      const v = money(row[col.credit]);
      if (Number.isNaN(v) || v < 0) m.warnings.push(`“${norm(row[col.credit])}” under credit is not an amount — ignored.`);
      else m.credit = v;
    }
    if (col.total >= 0) {
      const t = money(row[col.total]);
      if (!Number.isNaN(t)) m.sheetTotal = t;
      const sum = round2(m.amounts.reduce((s, a) => s + a.amount, 0));
      if (m.sheetTotal != null && Math.abs(m.sheetTotal - sum) > 0.009 && sec.amounts.length) {
        m.warnings.push(`Sheet total ${m.sheetTotal.toLocaleString('en-NG')} ≠ sum of amounts ${sum.toLocaleString('en-NG')} — the amounts are used.`);
      }
      // a list with only a TOTAL column: the total is the debt
      if (!sec.amounts.length && m.sheetTotal > 0) m.amounts.push({ key: `${sec.index}:total`, amount: m.sheetTotal });
    }
    members.push(m);
  });
  for (const s of sections) {
    if (!s.amounts.length && s.hasTotal) s.amounts.push({ index: -1, header: 'Total', key: `${s.index}:total` });
  }
  if (!sections.length) problems.push('No header row found. One row must have a column called “Name” or “Names”.');
  return { sections, members, problems, asOf: guessAsOf(intro.join(' ')) };
}

/**
 * Checks members against each other and the database.
 * status: 'new' | 'existing' (found by email/phone/name) | 'duplicate' (same person twice in the file) | 'error'
 */
export async function matchMembers(members, cfg) {
  const { rows: users } = await query(
    `SELECT u.id, u.full_name, lower(u.email) AS email, naces_phone_key(u.phone) AS phone, u.name_key,
            EXISTS (SELECT 1 FROM charges c WHERE c.user_id = u.id AND c.import_id IS NOT NULL AND NOT c.voided)
              OR EXISTS (SELECT 1 FROM payments p WHERE p.user_id = u.id AND p.import_id IS NOT NULL) AS has_opening
       FROM users u`
  );
  const byEmail = new Map(), byName = new Map(), byPhone = new Map();
  for (const u of users) {
    if (u.email) byEmail.set(u.email, u);
    if (u.phone) byPhone.set(u.phone, [...(byPhone.get(u.phone) || []), u]);
    byName.set(u.name_key, [...(byName.get(u.name_key) || []), u]);
  }
  const seenName = new Map(), seenEmail = new Map();
  for (const m of members) {
    m.name = cfg.titleCase ? titleCase(m.name) : m.name;
    const errs = [];
    if (m.name.length < 3) errs.push('Name is too short.');
    if (m.email && !/^\S+@\S+\.\S+$/.test(m.email)) errs.push(`Email “${m.email}” looks wrong.`);
    if (m.phone && !/^[0-9+\s-]{7,20}$/.test(m.phone)) errs.push(`Phone “${m.phone}” looks wrong.`);
    if (cfg.groups.length && m.group) {
      const g = cfg.groups.find((x) => low(x) === low(m.group));
      if (!g) errs.push(`${cfg.group_label} “${m.group}” is not one of: ${cfg.groups.join(', ')}.`);
      else m.group = g;
    } else if (!cfg.groups.length) m.group = '';
    if (!m.group && cfg.defaultGroup) m.group = cfg.defaultGroup;
    m.total = round2(m.amounts.reduce((s, a) => s + a.amount, 0));
    const key = nameKey(m.name);
    if (errs.length) { m.status = 'error'; m.reason = errs.join(' '); continue; }
    const dupLine = seenName.get(key) || (m.email && seenEmail.get(m.email));
    if (dupLine) { m.status = 'duplicate'; m.reason = `Same member as line ${dupLine} — skipped.`; continue; }
    seenName.set(key, m.line);
    if (m.email) seenEmail.set(m.email, m.line);
    const found = (m.email && byEmail.get(m.email)) || (m.phone && (byPhone.get(phoneKey(m.phone)) || []).length === 1 && byPhone.get(phoneKey(m.phone))[0])
      || ((byName.get(key) || []).length === 1 && byName.get(key)[0]) || null;
    if (!found && (byName.get(key) || []).length > 1) { m.status = 'error'; m.reason = 'More than one portal member has this name. Add their email to the list so the right one is used.'; continue; }
    if (found) {
      m.status = 'existing'; m.userId = found.id; m.existingName = found.full_name; m.hasOpening = found.has_opening;
      m.reason = found.has_opening ? 'Already on the portal with an opening balance — not changed.' : 'Already on the portal.';
    } else m.status = 'new';
  }
  return members;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** Finds a date in the sheet's title: "AS OF AUGUST, 2026" → 2026-08-31; "AS OF 05/09/2026" → 2026-09-05. */
export function guessAsOf(text) {
  const t = low(text);
  let m = t.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) {
    const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
    if (d.getUTCMonth() === +m[2] - 1) return d.toISOString().slice(0, 10);
  }
  m = t.match(new RegExp(`(\\d{1,2})?(?:st|nd|rd|th)?\\s*(${MONTHS.join('|')}|${MONTHS.map((x) => x.slice(0, 3)).join('|')})[a-z]*[\\s,]*(\\d{4})`));
  if (m) {
    const mon = MONTHS.findIndex((x) => x.startsWith(m[2].slice(0, 3)));
    const day = m[1] ? +m[1] : new Date(Date.UTC(+m[3], mon + 1, 0)).getUTCDate(); // month only → last day
    return new Date(Date.UTC(+m[3], mon, day)).toISOString().slice(0, 10);
  }
  return '';
}
