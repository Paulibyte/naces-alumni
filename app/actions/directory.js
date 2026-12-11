'use server';
import { revalidatePath } from 'next/cache';
import { query, audit } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { savePhoto, removeUpload, hasFile, PHOTO_MAX_BYTES } from '@/lib/uploads';
import { MAX_MEMBER_PHOTOS, PROFILE_STAFF } from '@/lib/directory';

const MODS = ['admin', 'publicity']; // can remove photos/biographies and choose the spotlight
const str = (v) => (v == null ? '' : String(v).trim());

function refresh(userId) {
  revalidatePath('/members');
  revalidatePath(`/members/${userId}`);
  revalidatePath('/members/edit');
  revalidatePath('/dashboard');
}

async function readPhoto(file) {
  if (!hasFile(file)) throw new Error('Choose a photo first.');
  if (file.size > PHOTO_MAX_BYTES) throw new Error('Photo is too large (max 12 MB).');
  return Buffer.from(await file.arrayBuffer());
}

/** Biography, occupation, location and privacy choices. */
export async function saveMyBio(_prev, fd) {
  const user = await requireUser();
  const v = {
    bio: str(fd.get('bio')).replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n'),
    occupation: str(fd.get('occupation')),
    location: str(fd.get('location')),
    in_directory: fd.get('in_directory') === 'on',
    show_phone: fd.get('show_phone') === 'on',
    show_email: fd.get('show_email') === 'on',
  };
  if (v.bio.length > 3000) return { error: 'Your biography is too long (3,000 characters max).', values: v };
  if (v.occupation.length > 120) return { error: 'Occupation is too long (120 characters max).', values: v };
  if (v.location.length > 120) return { error: 'Location is too long (120 characters max).', values: v };
  await query(
    `UPDATE users SET bio=$1, occupation=$2, location=$3, in_directory=$4, show_phone=$5, show_email=$6,
                      bio_updated_at = CASE WHEN COALESCE(bio,'') <> COALESCE($1,'') THEN now() ELSE bio_updated_at END
      WHERE id=$7`,
    [v.bio || null, v.occupation || null, v.location || null, v.in_directory, v.show_phone, v.show_email, user.id]
  );
  refresh(user.id);
  return { ok: true, at: Date.now(), values: v };
}

export async function uploadMyPhoto(_prev, fd) {
  const user = await requireUser();
  let saved;
  try {
    saved = await savePhoto(await readPhoto(fd.get('photo')), 'avatars', 1000, 320);
  } catch (e) {
    return { error: e.message || 'That photo could not be used. Try a JPG or PNG.' };
  }
  const { rows: [old] } = await query('SELECT photo_path, photo_thumb FROM users WHERE id = $1', [user.id]);
  await query('UPDATE users SET photo_path = $1, photo_thumb = $2 WHERE id = $3', [saved.path, saved.thumb, user.id]);
  await removeUpload(old?.photo_path);
  await removeUpload(old?.photo_thumb);
  refresh(user.id);
  return { ok: true, at: Date.now() };
}

export async function removeMyPhoto() {
  const user = await requireUser();
  const { rows: [old] } = await query('SELECT photo_path, photo_thumb FROM users WHERE id = $1', [user.id]);
  await query('UPDATE users SET photo_path = NULL, photo_thumb = NULL WHERE id = $1', [user.id]);
  await removeUpload(old?.photo_path);
  await removeUpload(old?.photo_thumb);
  refresh(user.id);
}

/** Extra photos on a member's own profile (graduation, family, events…). */
export async function addMemberPhoto(_prev, fd) {
  const user = await requireUser();
  const caption = str(fd.get('caption'));
  if (caption.length > 200) return { error: 'Caption is too long (200 characters max).' };
  const { rows: [{ n }] } = await query('SELECT COUNT(*)::int AS n FROM member_photos WHERE user_id = $1', [user.id]);
  if (n >= MAX_MEMBER_PHOTOS) return { error: `You can have up to ${MAX_MEMBER_PHOTOS} photos. Delete one to add another.` };
  let saved;
  try {
    saved = await savePhoto(await readPhoto(fd.get('photo')), 'mphotos', 1600, 400);
  } catch (e) {
    return { error: e.message || 'That photo could not be used. Try a JPG or PNG.' };
  }
  await query(
    'INSERT INTO member_photos (user_id, path, thumb, caption, width, height) VALUES ($1,$2,$3,$4,$5,$6)',
    [user.id, saved.path, saved.thumb, caption || null, saved.width, saved.height]
  );
  refresh(user.id);
  return { ok: true, at: Date.now() };
}

export async function deleteMemberPhoto(fd) {
  const user = await requireUser();
  const id = Number(fd.get('id'));
  const { rows: [p] } = await query('SELECT user_id, path, thumb FROM member_photos WHERE id = $1', [id || 0]);
  if (!p) return;
  const mod = MODS.includes(user.role);
  if (p.user_id !== user.id && !mod) return;
  await query('DELETE FROM member_photos WHERE id = $1', [id]);
  await removeUpload(p.path);
  await removeUpload(p.thumb);
  if (p.user_id !== user.id) await audit({ query }, user.id, 'directory.photo_remove', { member_id: p.user_id, photo_id: id });
  refresh(p.user_id);
}

/** PRO/Admin: take down an unsuitable profile photo or biography. */
export async function moderateProfile(fd) {
  const user = await requireUser(MODS);
  const memberId = Number(fd.get('member_id'));
  const what = str(fd.get('what'));
  const { rows: [m] } = await query('SELECT photo_path, photo_thumb FROM users WHERE id = $1', [memberId || 0]);
  if (!m) return;
  if (what === 'photo') {
    await query('UPDATE users SET photo_path = NULL, photo_thumb = NULL WHERE id = $1', [memberId]);
    await removeUpload(m.photo_path);
    await removeUpload(m.photo_thumb);
  } else if (what === 'bio') {
    await query('UPDATE users SET bio = NULL, bio_updated_at = now() WHERE id = $1', [memberId]);
  } else return;
  await audit({ query }, user.id, `directory.${what}_remove`, { member_id: memberId });
  refresh(memberId);
}

/** PRO/Admin: put a member in the spotlight (replaces the current one). */
export async function setSpotlight(_prev, fd) {
  const user = await requireUser(MODS);
  const memberId = Number(fd.get('member_id'));
  const note = str(fd.get('note'));
  const endsOn = str(fd.get('ends_on')) || null;
  if (note.length > 300) return { error: 'The note is too long (300 characters max).' };
  if (endsOn && (!/^\d{4}-\d{2}-\d{2}$/.test(endsOn) || endsOn < new Date().toISOString().slice(0, 10)))
    return { error: 'The end date must be today or later.' };
  const { rows: [m] } = await query(`SELECT id, in_directory FROM users WHERE id = $1 AND status = 'approved'`, [memberId || 0]);
  if (!m) return { error: 'Member not found.' };
  if (!m.in_directory) return { error: 'This member has chosen not to appear in the directory.' };
  await query('UPDATE member_spotlights SET ended_at = now() WHERE ended_at IS NULL');
  await query('INSERT INTO member_spotlights (user_id, note, ends_on, created_by) VALUES ($1,$2,$3,$4)', [memberId, note || null, endsOn, user.id]);
  await audit({ query }, user.id, 'directory.spotlight', { member_id: memberId, ends_on: endsOn });
  refresh(memberId);
  return { ok: true, at: Date.now() };
}

export async function endSpotlight() {
  const user = await requireUser(MODS);
  await query('UPDATE member_spotlights SET ended_at = now() WHERE ended_at IS NULL');
  await audit({ query }, user.id, 'directory.spotlight_end', {});
  revalidatePath('/members');
  revalidatePath('/dashboard');
}

/* ---------- Staff (Admin, PRO, Secretary) updating a member's profile for them ---------- */

async function staffTarget(fd) {
  const staff = await requireUser(PROFILE_STAFF);
  const memberId = Number(fd.get('member_id'));
  const { rows: [m] } = await query(`SELECT id, photo_path, photo_thumb FROM users WHERE id = $1 AND status = 'approved'`, [memberId || 0]);
  return { staff, m };
}

export async function staffSetMemberPhoto(_prev, fd) {
  const { staff, m } = await staffTarget(fd);
  if (!m) return { error: 'Member not found.' };
  let saved;
  try {
    saved = await savePhoto(await readPhoto(fd.get('photo')), 'avatars', 1000, 320);
  } catch (e) {
    return { error: e.message || 'That photo could not be used. Try a JPG or PNG.' };
  }
  await query('UPDATE users SET photo_path = $1, photo_thumb = $2 WHERE id = $3', [saved.path, saved.thumb, m.id]);
  await removeUpload(m.photo_path);
  await removeUpload(m.photo_thumb);
  await audit({ query }, staff.id, 'directory.photo_set_for', { member_id: m.id });
  refresh(m.id);
  revalidatePath('/executives', 'layout');
  return { ok: true, at: Date.now() };
}

export async function staffSaveMemberBio(_prev, fd) {
  const { staff, m } = await staffTarget(fd);
  const v = {
    bio: str(fd.get('bio')).replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n'),
    occupation: str(fd.get('occupation')),
    location: str(fd.get('location')),
  };
  if (!m) return { error: 'Member not found.', values: v };
  if (v.bio.length > 3000) return { error: 'The biography is too long (3,000 characters max).', values: v };
  if (v.occupation.length > 120 || v.location.length > 120) return { error: 'Occupation and town must be 120 characters or less.', values: v };
  await query(
    `UPDATE users SET bio=$1, occupation=$2, location=$3,
                      bio_updated_at = CASE WHEN COALESCE(bio,'') <> COALESCE($1,'') THEN now() ELSE bio_updated_at END
      WHERE id=$4`,
    [v.bio || null, v.occupation || null, v.location || null, m.id]
  );
  await audit({ query }, staff.id, 'directory.bio_set_for', { member_id: m.id });
  refresh(m.id);
  revalidatePath('/executives', 'layout');
  return { ok: true, at: Date.now(), values: v };
}
