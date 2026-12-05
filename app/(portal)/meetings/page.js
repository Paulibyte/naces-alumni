import Link from 'next/link';
import { requireUser, isExecutive } from '@/lib/auth';
import { query } from '@/lib/db';
import { fmtDateTime } from '@/lib/elections';
import { phaseOf, isOrganiser, livekitConfig } from '@/lib/meetings';
import { MeetingBadges } from './badges';
import Collapsible from '@/app/components/Collapsible';
import MeetingForm from './MeetingForm';

export default async function Meetings() {
  const user = await requireUser();
  const { rows } = await query(
    `SELECT m.*, (SELECT COUNT(*) FROM meeting_attendance a WHERE a.meeting_id=m.id)::int AS attended
       FROM meetings m WHERE (m.audience='all' OR $1) ORDER BY m.starts_at DESC LIMIT 100`,
    [isExecutive(user)]
  );
  const withPhase = rows.map((m) => ({ ...m, phase: phaseOf(m) }));
  const current = withPhase.filter((m) => ['open', 'upcoming'].includes(m.phase)).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  const past = withPhase.filter((m) => !['open', 'upcoming'].includes(m.phase));
  const organiser = isOrganiser(user);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Meetings</h1>
          <div className="muted">Board meetings and general meetings, online. Join with camera, mic, chat and screen sharing.</div>
        </div>
      </div>
      {organiser && !livekitConfig() && (
        <div className="alert info">Video isn&apos;t switched on yet: the meeting server details (LIVEKIT_URL, key and secret) are missing from the server&apos;s .env. You can still schedule meetings.</div>
      )}
      {organiser && (
        <Collapsible title="Schedule a meeting" defaultOpen={current.length === 0}>
          <MeetingForm />
        </Collapsible>
      )}
      <div className="card">
        <h2>Upcoming &amp; live</h2>
        {current.length === 0 && <div className="empty">No meetings scheduled.</div>}
        {current.map((m) => (
          <div key={m.id} className="doc-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <MeetingBadges m={m} />
              <div style={{ marginTop: 4 }}><Link href={`/meetings/${m.id}`}><b>{m.title}</b></Link></div>
              <div className="small muted">{fmtDateTime(m.starts_at)} · about {m.duration_min} min</div>
            </div>
            {m.phase === 'open' ? (
              <Link className="btn" href={`/meeting/${m.id}`}>Join meeting</Link>
            ) : (
              <Link className="btn secondary sm" href={`/meetings/${m.id}`}>Details</Link>
            )}
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Past meetings</h2>
        {past.length === 0 ? <div className="empty">None yet.</div> : (
          <table>
            <tbody>
              {past.map((m) => (
                <tr key={m.id}>
                  <td><Link href={`/meetings/${m.id}`}>{m.title}</Link><div className="small muted">{fmtDateTime(m.starts_at)}</div></td>
                  <td><MeetingBadges m={m} /></td>
                  <td className="small muted">{m.phase === 'cancelled' ? '' : `${m.attended} attended`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
