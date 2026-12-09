'use server';
import bcrypt from 'bcryptjs';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { query } from '@/lib/db';
import { createSession, destroySession } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { nameKey, phoneKey } from '@/lib/names';

const clean = (v) => (typeof v === 'string' ? v.trim() : '');

export async function registerAction(_prev, formData) {
  const data = {
    full_name: clean(formData.get('full_name')),
    email: clean(formData.get('email')).toLowerCase(),
    phone: clean(formData.get('phone')),
    alumni_set: clean(formData.get('alumni_set')),
    department: clean(formData.get('department')),
    matric_no: clean(formData.get('matric_no')),
  };
  const password = formData.get('password') || '';
  const confirm = formData.get('confirm') || '';

  if (data.full_name.length < 3) return { error: 'Enter your full name.', data };
  if (!/^\S+@\S+\.\S+$/.test(data.email)) return { error: 'Enter a valid email address.', data };
  if (!/^[0-9+\s-]{7,20}$/.test(data.phone)) return { error: 'Enter a valid phone number.', data };
  const cfg = await getSettings();
  if (cfg.groups.length) {
    if (!cfg.groups.includes(data.alumni_set)) return { error: `Choose your ${cfg.group_label.toLowerCase()}.`, data };
  } else data.alumni_set = '';
  if (cfg.dept_mode === 'hidden') data.department = '';
  else if (cfg.dept_mode === 'required' && !data.department) return { error: `Enter your ${cfg.dept_label.toLowerCase()}.`, data };
  if (cfg.idno_mode === 'hidden') data.matric_no = '';
  else if (cfg.idno_mode === 'required' && !data.matric_no) return { error: `Enter your ${cfg.idno_label.toLowerCase()}.`, data };
  if (password.length < 8) return { error: 'Password must be at least 8 characters.', data };
  if (password !== confirm) return { error: 'Passwords do not match.', data };

  const exists = await query('SELECT 1 FROM users WHERE lower(email) = $1', [data.email]);
  if (exists.rowCount) return { error: 'An account with this email already exists. Try logging in.', data };
  // Members imported from the association's list already have an account — they should log in, not register again
  const listed = await query(
    `SELECT 1 FROM users WHERE name_key = $1 AND created_by IS NOT NULL AND email IS NULL AND status = 'approved'`,
    [nameKey(data.full_name)]
  );
  if (listed.rowCount)
    return { error: 'You are already on the association’s member list, so you don’t need to register. Log in with your name and the password the Administrator sent you. If you didn’t get one, ask the Administrator.', data };

  const hash = await bcrypt.hash(password, 12);
  await query(
    `INSERT INTO users (full_name, email, phone, alumni_set, department, matric_no, password_hash, profile_completed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7, now())`,
    [data.full_name, data.email, data.phone, data.alumni_set || null, data.department || null, data.matric_no || null, hash]
  );
  redirect('/pending');
}

/** Finds the members a login could belong to: by email, phone, or name in any word order. */
async function findByLogin(ident) {
  if (ident.includes('@')) {
    return (await query('SELECT * FROM users WHERE lower(email) = $1', [ident.toLowerCase()])).rows;
  }
  if (/^[0-9+\s()-]{7,20}$/.test(ident)) {
    return (await query('SELECT * FROM users WHERE naces_phone_key(phone) = $1', [phoneKey(ident)])).rows;
  }
  const key = nameKey(ident);
  if (!key.includes(' ')) return []; // a single word could be anyone
  return (await query('SELECT * FROM users WHERE name_key = $1', [key])).rows;
}

const MAX_PER_LOGIN = 8, MAX_PER_IP = 40; // failed attempts allowed per 15 minutes

export async function loginAction(_prev, formData) {
  const ident = clean(formData.get('email')).replace(/\s+/g, ' ');
  const password = formData.get('password') || '';
  const back = { email: ident };
  if (!ident || !password) return { error: 'Enter your email, phone or name, and your password.', ...back };
  const h = await headers();
  const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || '';
  const identKey = ident.includes('@') ? ident.toLowerCase() : /^[0-9+\s()-]{7,20}$/.test(ident) ? 'p:' + phoneKey(ident) : 'n:' + nameKey(ident);

  const { rows: [f] } = await query(
    `SELECT COUNT(*) FILTER (WHERE ident = $1)::int AS by_login, COUNT(*) FILTER (WHERE ip = $2 AND $2 <> '')::int AS by_ip
       FROM login_failures WHERE created_at > now() - interval '15 minutes'`,
    [identKey, ip]
  );
  if (f.by_login >= MAX_PER_LOGIN || f.by_ip >= MAX_PER_IP)
    return { error: 'Too many failed attempts. Please wait 15 minutes and try again, or ask the Administrator to reset your password.', ...back };

  // If two members share a name or phone, the password tells them apart
  const candidates = await findByLogin(ident);
  let user = null;
  for (const c of candidates) {
    if (await bcrypt.compare(password, c.password_hash)) { user = c; break; }
  }
  if (!user) {
    await query('INSERT INTO login_failures (ident, ip) VALUES ($1, $2)', [identKey, ip]);
    await query(`DELETE FROM login_failures WHERE created_at < now() - interval '1 day'`);
    const asName = !ident.includes('@') && !/^[0-9+\s()-]{7,20}$/.test(ident);
    return {
      error: asName
        ? 'We could not log you in. Check the password, and type your name as it appears on the association’s list (surname and other names — any order). You can also use your email or phone number.'
        : 'Incorrect email/phone or password.',
      ...back,
    };
  }
  if (user.status === 'pending')
    return { error: 'Your registration is awaiting verification by the executives. You will be able to log in once approved.', ...back };
  if (user.status === 'rejected')
    return { error: `Your registration was not approved${user.status_note ? `: ${user.status_note}` : '.'}`, ...back };
  if (user.status === 'suspended') return { error: 'Your account is suspended. Please contact the executives.', ...back };

  await query('DELETE FROM login_failures WHERE ident = $1', [identKey]);
  await createSession(user.id);
  redirect(user.must_change_password ? '/account/password?first=1' : !user.profile_completed_at ? '/account/profile?first=1' : '/dashboard');
}

export async function logoutAction() {
  await destroySession();
  redirect('/login');
}
