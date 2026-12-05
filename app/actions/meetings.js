'use server';
import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { query, audit } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { parseLagos } from '@/lib/elections';
import { ORGANISER_ROLES, getMeeting, isHost, phaseOf, roomService } from '@/lib/meetings';

const str = (v) => (v == null ? '' : String(v).trim());

function refresh(id) {
  ['/meetings', '/dashboard'].forEach((p) => revalidatePath(p));
  if (id) revalidatePath(`/meetings/${id}`);
  revalidatePath('/', 'layout');
}

export async function saveMeeting(_prev, fd) {
  const user = await requireUser(ORGANISER_ROLES);
  const id = Number(fd.get('id')) || null;
  const title = str(fd.get('title'));
  const agenda = str(fd.get('agenda')) || null;
  const audience = str(fd.get('audience')) === 'executives' ? 'executives' : 'all';
  const startsRaw = str(fd.get('starts_at'));
  const starts = parseLagos(startsRaw);
  const duration = Number(fd.get('duration_min'));
  const values = { title, agenda, audience, starts_at: startsRaw, duration_min: duration };

  if (title.length < 3) return { error: 'Give the meeting a title.', values };
  if (!starts) return { error: 'Choose the date and time.', values };
  if (!(duration >= 15 && duration <= 480)) return { error: 'Choose how long the meeting will last.', values };

  if (id) {
    const m = await getMeeting(id);
    if (!m || m.status !== 'scheduled' || m.started_at) return { error: 'This meeting can no longer be changed.', values };
    await query('UPDATE meetings SET title=$1, agenda=$2, audience=$3, starts_at=$4, duration_min=$5 WHERE id=$6', [
      title, agenda, audience, starts, duration, id,
    ]);
    await audit({ query }, user.id, 'meeting.update', { meeting_id: id, title });
    refresh(id);
    return { ok: 'Meeting updated.' };
  }
  if (starts < new Date(Date.now() - 60 * 60000)) return { error: 'That time has already passed.', values };
  const room = `naces-${crypto.randomBytes(9).toString('base64url')}`;
  const { rows } = await query(
    `INSERT INTO meetings (title, agenda, audience, starts_at, duration_min, room_name, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [title, agenda, audience, starts, duration, room, user.id]
  );
  await audit({ query }, user.id, 'meeting.create', { meeting_id: rows[0].id, title, audience });
  refresh();
  redirect(`/meetings/${rows[0].id}?created=1`);
}

export async function cancelMeeting(fd) {
  const user = await requireUser();
  const m = await getMeeting(Number(fd.get('id')));
  if (!m || !isHost(user, m) || phaseOf(m) === 'ended' || m.status !== 'scheduled') return;
  await query(`UPDATE meetings SET status='cancelled', ended_at=now() WHERE id=$1`, [m.id]);
  await audit({ query }, user.id, 'meeting.cancel', { meeting_id: m.id });
  refresh(m.id);
}

/** Ends the meeting for everyone: closes the video room and stops anyone re-joining. */
export async function endMeeting(fd) {
  const user = await requireUser();
  const m = await getMeeting(Number(fd.get('id')));
  if (!m || !isHost(user, m) || m.status !== 'scheduled') return { error: 'Not allowed.' };
  await query(`UPDATE meetings SET status='ended', ended_at=now() WHERE id=$1`, [m.id]);
  try {
    await roomService()?.deleteRoom(m.room_name);
  } catch {
    // room already empty/closed — nothing to do
  }
  await audit({ query }, user.id, 'meeting.end', { meeting_id: m.id });
  refresh(m.id);
  return { ok: true };
}

/* ---------------- Host controls inside the room ---------------- */

async function hostCheck(meetingId) {
  const user = await requireUser();
  const m = await getMeeting(Number(meetingId));
  if (!m || !isHost(user, m) || phaseOf(m) !== 'open') return null;
  return { user, m, svc: roomService() };
}
const validIdentity = (s) => /^u\d+$/.test(s || '');

export async function hostLowerHand(meetingId, identity) {
  const h = await hostCheck(meetingId);
  if (!h || !validIdentity(identity)) return { error: 'Not allowed.' };
  await h.svc.updateParticipant(h.m.room_name, identity, { attributes: { hand: '' } });
  return { ok: true };
}

export async function hostMute(meetingId, identity, trackSid) {
  const h = await hostCheck(meetingId);
  if (!h || !validIdentity(identity) || !/^TR_\w+$/.test(trackSid || '')) return { error: 'Not allowed.' };
  await h.svc.mutePublishedTrack(h.m.room_name, identity, trackSid, true);
  return { ok: true };
}

export async function hostRemove(meetingId, identity) {
  const h = await hostCheck(meetingId);
  if (!h || !validIdentity(identity) || identity === `u${h.user.id}`) return { error: 'Not allowed.' };
  await h.svc.removeParticipant(h.m.room_name, identity);
  await audit({ query }, h.user.id, 'meeting.remove_participant', { meeting_id: h.m.id, member_id: Number(identity.slice(1)) });
  return { ok: true };
}
