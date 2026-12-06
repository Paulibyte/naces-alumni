import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { phaseOf, fmtDateTime } from '@/lib/elections';
import { PhaseBadge } from '../ui';
import ElectionForm from './ElectionForm';
import { getSettings } from '@/lib/settings';

export default async function ManageElections() {
  await requireUser(['electoral', 'admin']);
  const { rows } = await query(
    `SELECT e.*, (SELECT COUNT(*) FROM ballots b WHERE b.election_id=e.id)::int AS ballots
       FROM elections e ORDER BY e.created_at DESC`
  );
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Manage elections</h1>
          <div className="muted">Electoral Committee: set up elections, add contestants, then declare the results.</div>
        </div>
      </div>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2>All elections</h2>
          {rows.length === 0 ? <div className="empty">None yet.</div> : (
            <table>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <Link href={`/elections/manage/${e.id}`}><b>{e.title}</b></Link>
                      <div className="small muted">{fmtDateTime(e.starts_at)} – {fmtDateTime(e.closed_at || e.ends_at)}</div>
                    </td>
                    <td><PhaseBadge phase={phaseOf(e)} /><div className="small muted">{e.ballots} voted</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="card">
          <h2>New election</h2>
          <ElectionForm positions={(await getSettings()).positions} />
        </div>
      </div>
    </>
  );
}
