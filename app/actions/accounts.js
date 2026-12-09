'use server';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { query, withTransaction, audit } from '@/lib/db';
import { requireUser, createSession } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { generatePassword } from '@/lib/passwords';
import { reallocateMember } from '@/lib/finance';
import { readMemberSheet, matchMembers, parseCsv, readXlsx } from '@/lib/memberImport';
import { nameKey } from '@/lib/names';
import { round2 } from '@/lib/format';

const str = (v) => (v == null ? '' : String(v).trim());
const EMAIL = /^\S+@\S+\.\S+$/;
const PHONE = /^[0-9+\s-]{7,20}$/;

/** Checks one member's details against the registration settings. Returns { error } or { data }. */
function checkMember(raw, cfg) {
  const d = {
    full_name: str(raw.full_name),
    email: str(raw.email).toLowerCase(),
    phone: str(raw.phone),
    alumni_set: str(raw.group),
    department: str(raw.department),
    matric_no: str(raw.idno),
  };
  if (d.full_name.length < 3) return { error: 'Full name is missing.' };
  if (d.email && !EMAIL.test(d.email)) return { error: 'That email address looks wrong.' };
  if (d.phone && !PHONE.test(d.phone)) return { error: 'Phone number looks wrong.' };
  if (cfg.groups.length) {
    const match = cfg.groups.find((g) => g.toLowerCase() === d.alumni_set.toLowerCase());
    if (d.alumni_set && !match) return { error: `${cfg.group_label} “${d.alumni_set}” is not one of: ${cfg.groups.join(', ')}.` };
    d.alumni_set = match || '';
  } else d.alumni_set = '';
  if (cfg.dept_mode === 'hidden') d.department = '';
  if (cfg.idno_mode === 'hidden') d.matric_no = '';
  return { data: d };
}

async function insertMember(db, d, password, adminId, importId = null) {
  const hash = await bcrypt.hash(password, 10);
  const { rows } = await db.query(
    `INSERT INTO users (full_name, email, phone, alumni_set, department, matric_no, password_hash, status, approved_by, approved_at,
                        must_change_password, created_by, import_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'approved',$8,now(),true,$8,$9)
     ON CONFLICT ((lower(email))) DO NOTHING RETURNING id`,
    [d.full_name, d.email || null, d.phone || null, d.alumni_set || null, d.department || null, d.matric_no || null, hash, adminId, importId]
  );
  return rows[0]?.id || null;
}

/** Admin adds one member. The account is approved straight away; a password is generated and shown once. */
export async function addMember(_prev, fd) {
  const admin = await requireUser(['admin']);
  const cfg = await getSettings();
  const raw = Object.fromEntries(['full_name', 'email', 'phone', 'group', 'department', 'idno'].map((k) => [k, fd.get(k)]));
  const { error, data } = checkMember(raw, cfg);
  if (error) return { error, values: raw };
  // Without an email, the name is how they log in — so it must not clash with another member
  const same = await query('SELECT full_name, email FROM users WHERE name_key = $1', [nameKey(data.full_name)]);
  if (same.rowCount && (!data.email || same.rows.some((u) => !u.email)))
    return { error: `${same.rows[0].full_name} is already on the portal. If this is a different person, add their email (and ask them to log in with it).`, values: raw };
  const password = generatePassword();
  const id = await insertMember({ query }, data, password, admin.id);
  if (!id) return { error: `An account with ${data.email} already exists. Use “Reset password” on the Approved tab instead.`, values: raw };
  await audit({ query }, admin.id, 'member.add', { member_id: id, email: data.email || null }); // never the password
  revalidatePath('/admin/members');
  return { created: { id, name: data.full_name, email: data.email, phone: data.phone, password }, at: Date.now() };
}

/* ---------------- Import members with their opening balances ---------------- */

async function importCfg(fd) {
  const s = await getSettings();
  const defaultGroup = str(fd?.get('default_group'));
  return {
    groups: s.groups, group_label: s.group_label, dept_label: s.dept_label, idno_label: s.idno_label,
    titleCase: fd ? fd.get('keep_case') !== 'on' : true,
    defaultGroup: s.groups.includes(defaultGroup) ? defaultGroup : '',
    dept_mode: s.dept_mode, idno_mode: s.idno_mode,
  };
}

const plainMember = (m) => ({
  line: m.line, section: m.section, name: m.name, email: m.email, phone: m.phone, group: m.group,
  department: m.department, idno: m.idno, amounts: m.amounts, credit: m.credit, total: m.total,
  sheetTotal: m.sheetTotal, warnings: m.warnings, status: m.status, reason: m.reason || '', existingName: m.existingName || '',
  hasOpening: !!m.hasOpening,
});

/** Step 1: read the file (CSV or Excel) and show what will happen — nothing is saved. */
export async function previewImport(_prev, fd) {
  await requireUser(['admin']);
  const cfg = await importCfg(fd);
  let rows = null, fileName = '';
  const file = fd.get('csv_file');
  try {
    if (file && typeof file !== 'string' && file.size > 0) {
      if (file.size > 3 * 1024 * 1024) return { error: 'File is too large (max 3 MB).' };
      fileName = file.name || '';
      const buf = Buffer.from(await file.arrayBuffer());
      const isZip = buf[0] === 0x50 && buf[1] === 0x4b; // .xlsx files are zip archives
      if (isZip) rows = await readXlsx(buf);
      else if (/\.xls$/i.test(fileName) || buf[0] === 0xd0) return { error: 'Old .xls files cannot be read. Save it as .xlsx or CSV first (File → Save As).' };
      else rows = parseCsv(buf.toString('utf8').replace(/^﻿/, ''));
    } else {
      const text = str(fd.get('csv_text'));
      if (text) rows = parseCsv(text);
    }
  } catch {
    return { error: 'That file could not be read. Save it as Excel (.xlsx) or CSV and try again.' };
  }
  if (!rows) return { error: 'Choose a file (Excel or CSV) or paste the member list.' };
  if (rows.length > 5000) return { error: 'The file has too many rows (max 5,000).' };
  const sheet = readMemberSheet(rows, cfg);
  if (sheet.problems.length) return { error: sheet.problems.join(' ') };
  if (!sheet.members.length) return { error: 'No members found under the Name column.' };
  if (sheet.members.length > 1500) return { error: 'Import at most 1,500 members at a time.' };
  await matchMembers(sheet.members, cfg);
  const { rows: types } = await query(
    `SELECT id, name FROM payment_types WHERE active AND billing <> 'voluntary' ORDER BY name = 'Arrears brought forward' DESC, name`
  );
  return {
    preview: {
      fileName, asOf: sheet.asOf, members: sheet.members.map(plainMember), titleCase: cfg.titleCase, defaultGroup: cfg.defaultGroup,
      columns: sheet.sections.flatMap((sec) => sec.amounts.map((a) => ({ key: a.key, header: a.header, section: sec.index, sectionTitle: sec.title }))),
      sections: sheet.sections.map((s) => ({ index: s.index, title: s.title, hasCredit: s.hasCredit })),
      types,
    },
    at: Date.now(),
  };
}

const niceLabel = (h) => (h === h.toUpperCase() ? h.toLowerCase().replace(/(^|\s)([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Ii|Iii|Iv|Vi|Vii)\b/g, (x) => x.toUpperCase()) : h);

/** Step 2: create the accounts and record each member's balance as of the chosen date. */
export async function commitImport(_prev, fd) {
  const admin = await requireUser(['admin']);
  const cfg = await importCfg(fd);
  let members, columns;
  try {
    members = JSON.parse(fd.get('members') || '[]');
    columns = JSON.parse(fd.get('columns') || '[]');
  } catch { return { error: 'The preview expired. Upload the file again.' }; }
  if (!Array.isArray(members) || !members.length) return { error: 'Nothing to import. Upload the file again.' };
  const hasMoney = columns.length > 0 || members.some((m) => Number(m.credit) > 0);
  const asOf = str(fd.get('as_of')) || (hasMoney ? '' : new Date().toISOString().slice(0, 10));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || Number.isNaN(Date.parse(asOf))) return { error: 'Enter the date the balances are “as of”.' };
  if (asOf > new Date().toISOString().slice(0, 10)) return { error: 'The “as of” date cannot be in the future.' };
  const includeExisting = fd.get('include_existing') === 'on';

  // what each amount column becomes
  const { rows: types } = await query(`SELECT id, name FROM payment_types WHERE active AND billing <> 'voluntary'`);
  const colMap = new Map();
  for (const c of columns) {
    const label = str(fd.get(`label_${c.key}`)) || niceLabel(c.header);
    const typeId = Number(fd.get(`type_${c.key}`));
    const type = types.find((t) => t.id === typeId);
    if (!type) return { error: `Choose what “${c.header}” is (payment type).` };
    if (label.length > 120) return { error: `The name for “${c.header}” is too long.` };
    colMap.set(c.key, { label, typeId: type.id });
  }

  // Re-check everything against the database as it is now (the preview may be stale)
  const fresh = members.map((m) => ({
    line: Number(m.line), section: Number(m.section), name: str(m.name), email: str(m.email).toLowerCase(), phone: str(m.phone),
    group: str(m.group), department: str(m.department), idno: str(m.idno), warnings: [],
    amounts: (Array.isArray(m.amounts) ? m.amounts : []).map((a) => ({ key: String(a.key), amount: round2(Number(a.amount)) }))
      .filter((a) => a.amount > 0 && a.amount < 1e9 && colMap.has(a.key)),
    credit: Math.max(0, round2(Number(m.credit) || 0)),
  }));
  await matchMembers(fresh, { ...cfg, titleCase: false });
  const dateLabel = new Date(asOf + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

  const created = [], skipped = [];
  let balances = 0, owed = 0, credit = 0, existingUpdated = 0;
  await withTransaction(async (db) => {
    const { rows: [imp] } = await db.query(
      'INSERT INTO member_imports (file_name, balances_as_of, created_by) VALUES ($1,$2,$3) RETURNING id',
      [str(fd.get('file_name')).slice(0, 200) || null, asOf, admin.id]
    );
    for (const m of fresh) {
      if (m.status === 'error' || m.status === 'duplicate') { skipped.push({ line: m.line, name: m.name, reason: m.reason }); continue; }
      let userId = m.userId;
      if (m.status === 'existing') {
        if (!includeExisting || m.hasOpening || (!m.amounts.length && !m.credit)) { skipped.push({ line: m.line, name: m.name, reason: m.reason }); continue; }
        existingUpdated++;
      } else {
        const d = { full_name: m.name, email: m.email, phone: m.phone, alumni_set: m.group,
          department: cfg.dept_mode === 'hidden' ? '' : m.department, matric_no: cfg.idno_mode === 'hidden' ? '' : m.idno };
        const password = generatePassword();
        userId = await insertMember(db, d, password, admin.id, imp.id);
        if (!userId) { skipped.push({ line: m.line, name: m.name, reason: `Already has an account (${m.email}).` }); continue; }
        created.push({ name: m.name, email: m.email, phone: m.phone, password, owes: round2(m.amounts.reduce((s, a) => s + a.amount, 0)), credit: m.credit });
      }
      for (const a of m.amounts) {
        const c = colMap.get(a.key);
        await db.query(
          `INSERT INTO charges (user_id, payment_type_id, amount, description, due_date, created_by, import_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [userId, c.typeId, a.amount, `${c.label} — brought forward as of ${dateLabel}`, asOf, admin.id, imp.id]
        );
        owed = round2(owed + a.amount);
      }
      if (m.credit > 0) {
        await db.query(
          `INSERT INTO payments (user_id, purpose, amount, paid_on, method, reference, status, reviewed_by, reviewed_at, recorded_by, review_note, import_id)
           VALUES ($1,'dues',$2,$3,'opening_balance','Credit brought forward','confirmed',$4,now(),$4,$5,$6)`,
          [userId, m.credit, asOf, admin.id, `Imported credit as of ${dateLabel}`, imp.id]
        );
        credit = round2(credit + m.credit);
      }
      if (m.amounts.length || m.credit > 0) { balances++; await reallocateMember(db, userId); }
    }
    await db.query('UPDATE member_imports SET created_count=$1, balance_count=$2, total_owed=$3, total_credit=$4 WHERE id=$5',
      [created.length, balances, owed, credit, imp.id]);
    await audit(db, admin.id, 'member.import', { import_id: imp.id, created: created.length, existing_updated: existingUpdated,
      skipped: skipped.length, balances, total_owed: owed, total_credit: credit, as_of: asOf });
  });
  revalidatePath('/admin/members');
  revalidatePath('/finance');
  return { imported: { created, skipped, balances, owed, credit, existingUpdated, asOf }, at: Date.now() };
}


/** Admin generates a new password for a member who has forgotten theirs. Signs them out everywhere. */
export async function resetMemberPassword(memberId) {
  const admin = await requireUser(['admin']);
  const id = Number(memberId);
  if (!id || id === admin.id) return { error: 'Use “Change password” to change your own password.' };
  const password = generatePassword();
  const hash = await bcrypt.hash(password, 10);
  const { rows } = await query(
    `UPDATE users SET password_hash=$1, must_change_password=true WHERE id=$2 RETURNING full_name, email, phone`,
    [hash, id]
  );
  if (!rows[0]) return { error: 'Member not found.' };
  await query('DELETE FROM sessions WHERE user_id=$1', [id]);
  await audit({ query }, admin.id, 'member.password_reset', { member_id: id });
  return { name: rows[0].full_name, email: rows[0].email, phone: rows[0].phone, password };
}

/** Anyone changes their own password (required after the admin generated one). */
export async function changeMyPassword(_prev, fd) {
  const user = await requireUser(null, { passwordPage: true });
  const current = fd.get('current') || '';
  const next = fd.get('password') || '';
  const confirm = fd.get('confirm') || '';
  const { rows } = await query('SELECT password_hash FROM users WHERE id=$1', [user.id]);
  if (!(await bcrypt.compare(current, rows[0].password_hash))) return { error: 'Your current password is not correct.' };
  if (next.length < 8) return { error: 'The new password must be at least 8 characters.' };
  if (next !== confirm) return { error: 'The new passwords do not match.' };
  if (next === current) return { error: 'Choose a password different from the one you were given.' };
  const hash = await bcrypt.hash(next, 12);
  await query('UPDATE users SET password_hash=$1, must_change_password=false, password_changed_at=now() WHERE id=$2', [hash, user.id]);
  await query('DELETE FROM sessions WHERE user_id=$1', [user.id]); // sign out other devices…
  await createSession(user.id);                                   // …but keep this one
  await audit({ query }, user.id, 'member.password_change', null);
  redirect(user.profile_completed_at ? '/dashboard?password=changed' : '/account/profile?first=1&password=changed');
}

/** A member fills in (or later updates) their own details. Required after the admin created the account. */
export async function saveMyProfile(_prev, fd) {
  const user = await requireUser(null, { profilePage: true });
  const cfg = await getSettings();
  const v = {
    email: str(fd.get('email')).toLowerCase(), phone: str(fd.get('phone')), alumni_set: str(fd.get('alumni_set')),
    department: str(fd.get('department')), matric_no: str(fd.get('matric_no')),
  };
  if (v.email && !EMAIL.test(v.email)) return { error: 'That email address looks wrong.', values: v };
  if (!PHONE.test(v.phone)) return { error: 'Enter your phone / WhatsApp number.', values: v };
  if (cfg.groups.length) {
    if (!cfg.groups.includes(v.alumni_set)) return { error: `Choose your ${cfg.group_label.toLowerCase()}.`, values: v };
  } else v.alumni_set = '';
  if (cfg.dept_mode === 'hidden') v.department = '';
  else if (cfg.dept_mode === 'required' && !v.department) return { error: `Enter your ${cfg.dept_label.toLowerCase()}.`, values: v };
  if (cfg.idno_mode === 'hidden') v.matric_no = '';
  else if (cfg.idno_mode === 'required' && !v.matric_no) return { error: `Enter your ${cfg.idno_label.toLowerCase()}.`, values: v };
  if (v.email) {
    const taken = await query('SELECT 1 FROM users WHERE lower(email) = $1 AND id <> $2', [v.email, user.id]);
    if (taken.rowCount) return { error: 'Another member already uses that email. Leave it blank or use a different one.', values: v };
  }
  const first = !user.profile_completed_at;
  await query(
    `UPDATE users SET email=$1, phone=$2, alumni_set=$3, department=$4, matric_no=$5,
                      profile_completed_at = COALESCE(profile_completed_at, now())
      WHERE id=$6`,
    [v.email || null, v.phone, v.alumni_set || null, v.department || null, v.matric_no || null, user.id]
  );
  await audit({ query }, user.id, first ? 'member.profile_complete' : 'member.profile_update', { email_added: !!v.email });
  revalidatePath('/', 'layout');
  if (first) redirect('/dashboard?profile=done');
  return { ok: true, at: Date.now(), values: v };
}
