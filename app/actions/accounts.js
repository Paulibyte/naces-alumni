'use server';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { query, withTransaction, audit } from '@/lib/db';
import { requireUser, createSession } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { generatePassword } from '@/lib/passwords';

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
  if (!EMAIL.test(d.email)) return { error: 'A valid email is needed (members log in with it).' };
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

async function insertMember(db, d, password, adminId) {
  const hash = await bcrypt.hash(password, 10);
  const { rows } = await db.query(
    `INSERT INTO users (full_name, email, phone, alumni_set, department, matric_no, password_hash, status, approved_by, approved_at,
                        must_change_password, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'approved',$8,now(),true,$8)
     ON CONFLICT ((lower(email))) DO NOTHING RETURNING id`,
    [d.full_name, d.email, d.phone || null, d.alumni_set || null, d.department || null, d.matric_no || null, hash, adminId]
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
  const password = generatePassword();
  const id = await insertMember({ query }, data, password, admin.id);
  if (!id) return { error: `An account with ${data.email} already exists. Use “Reset password” on the Approved tab instead.`, values: raw };
  await audit({ query }, admin.id, 'member.add', { member_id: id, email: data.email }); // never the password
  revalidatePath('/admin/members');
  return { created: { id, name: data.full_name, email: data.email, phone: data.phone, password }, at: Date.now() };
}

/** Very small CSV reader: commas, quotes ("Okafor, Chidi"), header row. */
function parseCsv(text) {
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

const HEADERS = {
  full_name: ['name', 'full name', 'full_name', 'fullname', 'member', 'member name'],
  email: ['email', 'e-mail', 'email address'],
  phone: ['phone', 'phone number', 'mobile', 'whatsapp', 'telephone', 'gsm'],
  group: ['group', 'set', 'class', 'chapter', 'branch'],
  department: ['department', 'dept', 'course', 'town'],
  idno: ['matric', 'matric no', 'matric number', 'reg no', 'id', 'id number', 'membership number', 'idno'],
};

/** Admin imports many members from a CSV file (or pasted text). Each gets a generated password. */
export async function importMembers(_prev, fd) {
  const admin = await requireUser(['admin']);
  const cfg = await getSettings();
  let text = str(fd.get('csv_text'));
  const file = fd.get('csv_file');
  if (file && typeof file !== 'string' && file.size > 0) {
    if (file.size > 1024 * 1024) return { error: 'File is too large (max 1 MB, about 5,000 members).' };
    text = (await file.text()).replace(/^﻿/, '');
  }
  if (!text) return { error: 'Choose a CSV file or paste the member list.' };
  const rows = parseCsv(text);
  if (rows.length < 2) return { error: 'The list needs a header row (e.g. Name, Email, Phone) and at least one member.' };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = Object.fromEntries(Object.entries(HEADERS).map(([k, names]) => [k, head.findIndex((h) => names.includes(h) || h === cfg.group_label.toLowerCase() && k === 'group')]));
  if (col.full_name < 0 || col.email < 0) return { error: 'The header row must include at least “Name” and “Email” columns.' };
  if (rows.length - 1 > 1000) return { error: 'Import at most 1,000 members at a time.' };

  const created = [], skipped = [];
  const seen = new Set();
  await withTransaction(async (db) => {
    for (const [i, r] of rows.slice(1).entries()) {
      const raw = Object.fromEntries(Object.entries(col).map(([k, c]) => [k, c >= 0 ? r[c] : '']));
      const line = i + 2;
      const { error, data } = checkMember(raw, cfg);
      if (error) { skipped.push({ line, name: str(raw.full_name) || '—', reason: error }); continue; }
      if (seen.has(data.email)) { skipped.push({ line, name: data.full_name, reason: 'Same email appears twice in the list.' }); continue; }
      seen.add(data.email);
      const password = generatePassword();
      const id = await insertMember(db, data, password, admin.id);
      if (!id) { skipped.push({ line, name: data.full_name, reason: `Already has an account (${data.email}).` }); continue; }
      created.push({ name: data.full_name, email: data.email, phone: data.phone, password });
    }
    await audit(db, admin.id, 'member.import', { created: created.length, skipped: skipped.length });
  });
  revalidatePath('/admin/members');
  return { imported: { created, skipped }, at: Date.now() };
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
  redirect('/dashboard?password=changed');
}
