import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { fmtDateTime, toLagosInput } from '@/lib/elections';
import { getMeeting, phaseOf, canSee, isHost } from '@/lib/meetings';
import { cancelMeeting } from '@/app/actions/meetings';
import PostBody from '@/app/components/PostBody';
import { MeetingBadges } from '../badges';
import MeetingForm from '../MeetingForm';
import EndMeetingButton from './EndMeetingButton';

export default async function MeetingDetail({ params, searchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const m = await getMeeting(Number((await params).id));
  if (!m || !canSee(user, m)) notFound();
  const phase = phaseOf(m);
  const host = isHost(user, m);
  const { rows: attendees } = await query(
    `SELECT u.full_name, a.first_joined_at, a.joins FROM meeting_attendance a JOIN users u ON u.id=a.user_id
      WHERE a.meeting_id=$1 ORDER BY a.first_joined_at`,
    [m.id]
  );
  const editable = host && m.status === 'scheduled' && !m.started_at && phase !== 'ended';

  return (
    <div style={{ maxWidth: 860 }}>
      <div className="small" style={{ marginBottom: 10 }}><Link href="/meetings">← Meetings</Link></div>
      {sp?.created && <div className="alert ok">Meeting scheduled. Members who can attend will see it under Meetings, and a Join button appears 15 minutes before the start.</div>}
      {sp?.left && <div className="alert ok">You have left the meeting.</div>}
      <div className="page-head">
        <div>
          <MeetingBadges m={m} />
          <h1 style={{ marginTop: 6 }}>{m.title}</h1>
          <div className="muted small">{fmtDateTime(m.starts_at)} · about {m.duration_min} minutes · called by {m.organiser}</div>
        </div>
        {phase === 'open' && <Link className="btn" href={`/meeting/${m.id}`}>Join meeting</Link>}
      </div>
      {phase === 'upcoming' && <div className="alert info">You can join from 15 minutes before the start time.</div>}

      {m.agenda && (
        <div className="card">
          <h2>Agenda</h2>
          <PostBody text={m.agenda} />
        </div>
      )}

      {host && phase === 'open' && (
        <div className="card">
          <h2>Host</h2>
          <p className="small muted">As host you can lower raised hands, mute or remove participants inside the meeting, and end it for everyone.</p>
          <EndMeetingButton meetingId={m.id} />
        </div>
      )}

      {(phase !== 'upcoming' || attendees.length > 0) && phase !== 'cancelled' && (
        <div className="card">
          <h2>Attendance ({attendees.length})</h2>
          {attendees.length === 0 ? <div className="empty">Nobody has joined yet.</div> : host ? (
            <table>
              <tbody>
                {attendees.map((a, i) => (
                  <tr key={i}><td>{a.full_name}</td><td className="small muted">joined {fmtDateTime(a.first_joined_at)}{a.joins > 1 ? ` · rejoined ${a.joins - 1}×` : ''}</td></tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="small">{attendees.map((a) => a.full_name).join(', ')}</p>
          )}
        </div>
      )}

      {editable && (
        <div className="card">
          <h2>Edit meeting</h2>
          <MeetingForm meeting={{ id: m.id, title: m.title, agenda: m.agenda, audience: m.audience, duration_min: m.duration_min, starts_at: toLagosInput(m.starts_at) }} />
          <form action={cancelMeeting} style={{ marginTop: 14 }}>
            <input type="hidden" name="id" value={m.id} />
            <details>
              <summary className="small muted">Cancel this meeting</summary>
              <button className="btn danger sm" style={{ marginTop: 6 }}>Yes, cancel it</button>
            </details>
          </form>
        </div>
      )}
    </div>
  );
}
