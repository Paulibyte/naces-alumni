import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { query } from './db';
import { isExecutive } from './auth';

export const ORGANISER_ROLES = ['secretary', 'admin'];
export const isOrganiser = (u) => u && ORGANISER_ROLES.includes(u.role);
const EARLY_MIN = 15;        // members can enter 15 minutes before the start time
const GRACE_HOURS = 3;       // a meeting nobody ends closes itself 3 hours after its planned finish

export function livekitConfig() {
  const url = process.env.LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) return null;
  return { url, key, secret, httpUrl: url.replace(/^ws/, 'http') };
}

/** cancelled | ended | upcoming | open */
export function phaseOf(m, now = new Date()) {
  if (m.status === 'cancelled') return 'cancelled';
  if (m.status === 'ended') return 'ended';
  const start = new Date(m.starts_at).getTime();
  const autoEnd = start + (m.duration_min * 60 + GRACE_HOURS * 3600) * 1000;
  if (now.getTime() >= autoEnd) return 'ended';
  if (now.getTime() < start - EARLY_MIN * 60000) return 'upcoming';
  return 'open';
}

export const PHASE_LABELS = { upcoming: 'Upcoming', open: 'Open — you can join', ended: 'Ended', cancelled: 'Cancelled' };

export const canSee = (user, m) => m.audience === 'all' || isExecutive(user);
export const isHost = (user, m) => isOrganiser(user) || m.created_by === user.id;

export async function getMeeting(id) {
  const { rows } = await query(
    `SELECT m.*, u.full_name AS organiser FROM meetings m LEFT JOIN users u ON u.id = m.created_by WHERE m.id = $1`,
    [id]
  );
  return rows[0] || null;
}

/** Meetings the user may join right now (for the sidebar count and dashboard banner). */
export async function getOpenMeetings(user) {
  const { rows } = await query(
    `SELECT * FROM meetings WHERE status = 'scheduled'
       AND starts_at - interval '${EARLY_MIN} minutes' <= now()
       AND starts_at + (duration_min * interval '1 minute') + interval '${GRACE_HOURS} hours' > now()
       AND (audience = 'all' OR $1)
     ORDER BY starts_at`,
    [isExecutive(user)]
  );
  return rows;
}

/** Short-lived pass that lets this member into this meeting's video room. */
export async function createJoinToken(user, m) {
  const cfg = livekitConfig();
  const host = isHost(user, m);
  const at = new AccessToken(cfg.key, cfg.secret, {
    identity: `u${user.id}`,
    name: user.full_name,
    ttl: '6h',
    metadata: JSON.stringify({ host, role: user.role }),
    attributes: { host: host ? '1' : '' },
  });
  at.addGrant({
    room: m.room_name,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,       // chat
    canUpdateOwnMetadata: true, // raise / lower own hand
    roomAdmin: host,
  });
  return at.toJwt();
}

export function roomService() {
  const cfg = livekitConfig();
  return cfg ? new RoomServiceClient(cfg.httpUrl, cfg.key, cfg.secret) : null;
}

export async function recordJoin(meetingId, userId) {
  await query(
    `INSERT INTO meeting_attendance (meeting_id, user_id) VALUES ($1, $2)
     ON CONFLICT (meeting_id, user_id) DO UPDATE SET last_joined_at = now(), joins = meeting_attendance.joins + 1`,
    [meetingId, userId]
  );
  await query('UPDATE meetings SET started_at = COALESCE(started_at, now()) WHERE id = $1', [meetingId]);
}
