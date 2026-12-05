import Link from 'next/link';
import { requireUser, isElectoral } from '@/lib/auth';
import { query } from '@/lib/db';
import { phaseOf, fmtDateTime } from '@/lib/elections';
import { PhaseBadge } from './ui';

const ORDER = { open: 0, upcoming: 1, closed: 2, declared: 3 };

export default async function Elections() {
  const user = await requireUser();
  const { rows } = await query(
    `SELECT e.*, (SELECT COUNT(*) FROM election_positions p WHERE p.election_id=e.id)::int AS positions,
            EXISTS (SELECT 1 FROM ballots b WHERE b.election_id=e.id AND b.user_id=$1) AS voted
       FROM elections e WHERE e.status <> 'draft' ORDER BY e.starts_at DESC`,
    [user.id]
  );
  const list = rows.map((e) => ({ ...e, phase: phaseOf(e) })).sort((a, b) => ORDER[a.phase] - ORDER[b.phase]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Elections</h1>
          <div className="muted">Vote for the association&apos;s executives. Your vote is secret — the app records that you voted, never who you voted for.</div>
        </div>
        {isElectoral(user) && <Link href="/elections/manage" className="btn secondary">Manage elections</Link>}
      </div>
      {list.length === 0 && <div className="card empty">No elections yet.</div>}
      {list.map((e) => (
        <Link key={e.id} href={`/elections/${e.id}`} className={`post-card ${e.phase === 'open' && !e.voted ? 'unread' : ''}`} style={{ marginBottom: 12 }}>
          <div className="post-card-body">
            <div className="post-meta">
              <PhaseBadge phase={e.phase} />
              {e.voted && <span className="badge b-confirmed">You voted</span>}
            </div>
            <h2 className="post-title">{e.title}</h2>
            <div className="small muted" style={{ marginTop: 4 }}>
              {e.positions} position{e.positions === 1 ? '' : 's'} · Voting {fmtDateTime(e.starts_at)} – {fmtDateTime(e.closed_at || e.ends_at)}
            </div>
            {e.phase === 'open' && !e.voted && <div style={{ marginTop: 10 }}><span className="btn sm">Vote now</span></div>}
            {e.phase === 'declared' && <div style={{ marginTop: 10 }}><span className="btn secondary sm">See results</span></div>}
          </div>
        </Link>
      ))}
    </>
  );
}
