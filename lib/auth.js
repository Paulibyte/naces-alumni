import crypto from 'crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { query } from './db';

const COOKIE = 'naces_session';
const SESSION_DAYS = 14;

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    sha256(token),
    userId,
    expires,
  ]);
  await query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId]);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
  jar.delete(COOKIE);
}

export async function getCurrentUser() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.alumni_set, u.department, u.role, u.status, u.must_change_password, u.profile_completed_at, u.matric_no
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)]
  );
  const user = rows[0];
  if (!user || user.status !== 'approved') return null;
  return user;
}

export const ROLE_LABELS = {
  member: 'Member',
  fin_sec: 'Financial Secretary',
  treasurer: 'Treasurer',
  president: 'President',
  publicity: 'Publicity Secretary (PRO)',
  electoral: 'Electoral Committee',
  secretary: 'Secretary',
  admin: 'Administrator',
};
export const isFinance = (u) => u && (u.role === 'fin_sec' || u.role === 'admin');
export const isAdmin = (u) => u && u.role === 'admin';
export const isElectoral = (u) => u && (u.role === 'electoral' || u.role === 'admin');
export const isLibrarian = (u) => u && ['secretary', 'publicity', 'admin'].includes(u.role);
export const isExecutive = (u) => u && u.role !== 'member';
export const isPublisher = (u) => u && (u.role === 'publicity' || u.role === 'admin');

/** Use in pages/actions. roles: optional array of allowed roles. */
export async function requireUser(roles, { passwordPage = false, profilePage = false } = {}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  // Someone logging in with a password the admin generated must choose their own before doing anything else
  if (user.must_change_password && !passwordPage) redirect('/account/password?first=1');
  // …and members added by the admin (often with just a name) fill in their details next
  if (!user.must_change_password && !user.profile_completed_at && !passwordPage && !profilePage) redirect('/account/profile?first=1');
  if (roles && !roles.includes(user.role)) redirect('/dashboard');
  return user;
}
