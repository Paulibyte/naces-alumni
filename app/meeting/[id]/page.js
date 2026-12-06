import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getMeeting, phaseOf, canSee, isHost, livekitConfig, createJoinToken, recordJoin } from '@/lib/meetings';
import { fmtDateTime } from '@/lib/elections';
import MeetingRoom from './MeetingRoom';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Meeting' };

function Notice({ title, children, back }) {
  return (
    <div className="auth">
      <div className="auth-card">
        <h2>{title}</h2>
        <p>{children}</p>
        <Link className="btn" href={back}>Back</Link>
      </div>
    </div>
  );
}

// Full-screen room (outside the sidebar layout). Access is checked here before a join pass is issued.
export default async function RoomPage({ params }) {
  const user = await requireUser();
  const m = await getMeeting(Number((await params).id));
  if (!m || !canSee(user, m)) notFound();
  const phase = phaseOf(m);
  const back = `/meetings/${m.id}`;
  if (phase === 'upcoming') return <Notice title={m.title} back={back}>This meeting opens at {fmtDateTime(new Date(new Date(m.starts_at) - 15 * 60000))}, 15 minutes before it starts.</Notice>;
  if (phase !== 'open') return <Notice title={m.title} back={back}>This meeting has {phase === 'cancelled' ? 'been cancelled' : 'ended'}.</Notice>;
  const cfg = livekitConfig();
  if (!cfg) return <Notice title="Video not set up yet" back={back}>The meeting server has not been connected yet. Please tell the administrator.</Notice>;

  const token = await createJoinToken(user, m);
  await recordJoin(m.id, user.id);
  return (
    <MeetingRoom
      token={token}
      serverUrl={cfg.url}
      meetingId={m.id}
      title={m.title}
      isHost={isHost(user, m)}
      myIdentity={`u${user.id}`}
      orgName={(await getSettings()).org_name}
    />
  );
}
