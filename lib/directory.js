import { query } from './db';

export const MAX_MEMBER_PHOTOS = 6;
// Can upload a photo / edit the biography on a member's behalf (members who can't do it themselves)
export const PROFILE_STAFF = ['admin', 'publicity', 'secretary'];

/** Members shown in the directory: approved and not hidden by their own choice. */
export async function listMembers({ q = '', group = '', withPhoto = false } = {}) {
  const { rows } = await query(
    `SELECT id, full_name, alumni_set, department, occupation, location, photo_thumb, role,
            (bio IS NOT NULL AND bio <> '') AS has_bio
       FROM users
      WHERE status = 'approved' AND in_directory
        AND ($1 = '' OR full_name ILIKE '%' || $1 || '%' OR occupation ILIKE '%' || $1 || '%' OR location ILIKE '%' || $1 || '%')
        AND ($2 = '' OR alumni_set = $2)
        AND (NOT $3 OR photo_thumb IS NOT NULL)
      ORDER BY (photo_thumb IS NULL), full_name`,
    [q, group, withPhoto]
  );
  return rows;
}

export async function directoryCounts() {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS listed, COUNT(*) FILTER (WHERE photo_thumb IS NOT NULL)::int AS with_photo,
            COUNT(*) FILTER (WHERE bio IS NOT NULL AND bio <> '')::int AS with_bio
       FROM users WHERE status = 'approved' AND in_directory`
  );
  return rows[0];
}

/** One member's profile as another member may see it (null if hidden/not found). */
export async function getMemberProfile(id, viewer, { force = false, showContact = false } = {}) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const { rows: [m] } = await query(
    `SELECT id, full_name, alumni_set, department, occupation, location, bio, bio_updated_at, photo_path, photo_thumb,
            role, in_directory, show_phone, show_email, phone, email, created_at
       FROM users WHERE id = $1 AND status = 'approved'`,
    [id]
  );
  if (!m) return null;
  const self = viewer.id === m.id;
  const moderator = ['admin', 'publicity'].includes(viewer.role);
  if (!m.in_directory && !self && !moderator && !force) return null;
  if (!self && !showContact) {
    if (!m.show_phone) m.phone = null;
    if (!m.show_email) m.email = null;
  }
  const { rows: photos } = await query(
    'SELECT id, path, thumb, caption, width, height, created_at FROM member_photos WHERE user_id = $1 ORDER BY created_at',
    [id]
  );
  return { ...m, photos, self, moderator, staff: PROFILE_STAFF.includes(viewer.role) };
}

/** The member currently in the spotlight, if any. */
export async function getSpotlight() {
  const { rows: [s] } = await query(
    `SELECT s.id, s.note, s.starts_at, s.ends_on, u.id AS user_id, u.full_name, u.alumni_set, u.occupation, u.location,
            u.photo_thumb, u.photo_path, left(u.bio, 400) AS bio
       FROM member_spotlights s JOIN users u ON u.id = s.user_id
      WHERE s.ended_at IS NULL AND (s.ends_on IS NULL OR s.ends_on >= CURRENT_DATE)
        AND u.status = 'approved' AND u.in_directory
      ORDER BY s.starts_at DESC LIMIT 1`
  );
  return s || null;
}

export const initials = (name) =>
  String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';
