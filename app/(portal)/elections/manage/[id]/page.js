import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { query } from '@/lib/db';
import {
  getElection, getResults, phaseOf, fmtDateTime, toLagosInput, eligibilityText, countEligible,
} from '@/lib/elections';
import {
  publishElection, unpublishElection, closeElection, declareResults, deleteElection, removePosition,
  removeCandidate, disqualifyCandidate, reinstateCandidate,
} from '@/app/actions/elections';
import { PhaseBadge, CandidateAvatar, ResultsTable } from '../../ui';
import ElectionForm from '../ElectionForm';
import { AddPositionForm, AddCandidateForm } from './forms';

export default async function ManageElection({ params, searchParams }) {
  await requireUser(['electoral', 'admin']);
  const sp = await searchParams;
  const e = await getElection(Number((await params).id));
  if (!e) notFound();
  const phase = phaseOf(e);
  const editable = ['draft', 'upcoming'].includes(phase);
  const { rows: members } = await query(`SELECT id, full_name FROM users WHERE status='approved' ORDER BY full_name`);
  const { rows: [{ n: ballots }] } = await query('SELECT COUNT(*)::int AS n FROM ballots WHERE election_id=$1', [e.id]);
  const eligible = await countEligible(e);
  // Committee sees tallies only once voting has closed (or live if the election allows it)
  const results = ['closed', 'declared'].includes(phase) || (e.live_results && phase === 'open') ? await getResults(e) : null;

  return (
    <>
      <div className="small"><Link href="/elections/manage">← Manage elections</Link></div>
      <div className="page-head">
        <div>
          <PhaseBadge phase={phase} />
          <h1 style={{ marginTop: 6 }}>{e.title}</h1>
          <div className="muted small">{fmtDateTime(e.starts_at)} – {fmtDateTime(e.closed_at || e.ends_at)} · {eligibilityText(e)}</div>
        </div>
        <Link className="btn secondary" href={`/elections/${e.id}`}>View as member</Link>
      </div>
      {sp?.error && <div className="alert error">{sp.error}</div>}

      {/* ---- Status & actions ---- */}
      <div className="card">
        <div className="grid g3" style={{ marginBottom: 14 }}>
          <div className="stat"><div className="label">Members who can vote now</div><div className="value">{eligible}</div></div>
          <div className="stat good"><div className="label">Have voted</div><div className="value">{ballots}</div></div>
          <div className="stat"><div className="label">Turnout</div><div className="value">{eligible ? Math.round((ballots / Math.max(eligible, ballots)) * 100) : 0}%</div></div>
        </div>
        <form className="row-actions">
          <input type="hidden" name="id" value={e.id} />
          {phase === 'draft' && (
            <>
              <button className="btn" formAction={publishElection}>Publish to members</button>
              <span className="small muted">Members see it once published; voting opens automatically at the start time.</span>
            </>
          )}
          {phase === 'upcoming' && <button className="btn secondary" formAction={unpublishElection}>Unpublish (back to draft)</button>}
          {phase === 'open' && (
            <details>
              <summary className="btn secondary sm">Close voting early…</summary>
              <div style={{ marginTop: 8 }}>
                <button className="btn danger sm" formAction={closeElection}>Yes, close voting now</button>
              </div>
            </details>
          )}
          {phase === 'closed' && (
            <>
              <label style={{ fontWeight: 400 }}><input type="checkbox" name="announce" defaultChecked /> Also post the winners as an urgent announcement</label>
              <button className="btn" formAction={declareResults}>Declare results</button>
            </>
          )}
          {phase === 'declared' && <span className="small muted">Results declared {fmtDateTime(e.declared_at)}. They are final and visible to all members.</span>}
          {phase === 'draft' && (
            <details style={{ marginLeft: 'auto' }}>
              <summary className="small muted">Delete election</summary>
              <button className="btn danger sm" formAction={deleteElection} style={{ marginTop: 6 }}>Delete permanently</button>
            </details>
          )}
        </form>
        {phase === 'open' && !e.live_results && (
          <p className="small muted" style={{ marginBottom: 0 }}>Vote counts stay hidden — even from the committee — until voting closes.</p>
        )}
      </div>

      {results && (
        <div className="card">
          <h2>{phase === 'declared' ? 'Final results' : phase === 'closed' ? 'Results (not yet declared)' : 'Live results'}</h2>
          <ResultsTable results={results} declared={phase === 'declared'} />
          {results.positions.some((p) => p.tie) && phase === 'closed' && (
            <div className="alert info">There is a tie. Declaring will show it as a tie; the committee should announce how it will be resolved (e.g. a run-off election).</div>
          )}
        </div>
      )}

      {/* ---- Positions & contestants ---- */}
      <div className="card">
        <h2>Positions &amp; contestants</h2>
        {!editable && <p className="small muted">The ballot is locked because voting has started. You can still mark a contestant as withdrawn/disqualified; their votes are then left out of the count.</p>}
        {e.positions.length === 0 && <div className="empty">No positions yet.</div>}
        {e.positions.map((p) => (
          <div key={p.id} className="result-block">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <h3 style={{ margin: 0 }}>{p.title}</h3>
              {editable && (
                <form action={removePosition}>
                  <input type="hidden" name="position_id" value={p.id} />
                  <button className="link-btn">Remove position</button>
                </form>
              )}
            </div>
            {p.candidates.length === 0 && <div className="small" style={{ color: 'var(--red)', marginTop: 4 }}>No contestant yet.</div>}
            {p.candidates.map((c) => (
              <div key={c.id} className="cand" style={{ marginTop: 8, opacity: c.disqualified ? 0.6 : 1 }}>
                <CandidateAvatar c={c} size={44} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{c.full_name}</b>
                  {c.disqualified && <span className="badge b-rejected" style={{ marginLeft: 6 }}>Disqualified{c.disq_reason ? `: ${c.disq_reason}` : ''}</span>}
                  {c.manifesto && <div className="small muted">{c.manifesto.slice(0, 120)}{c.manifesto.length > 120 ? '…' : ''}</div>}
                </div>
                {phase !== 'declared' && (
                  <form className="row-actions">
                    <input type="hidden" name="candidate_id" value={c.id} />
                    {editable && <button className="btn secondary sm" formAction={removeCandidate}>Remove</button>}
                    {!editable && !c.disqualified && (
                      <details>
                        <summary className="small muted">Disqualify</summary>
                        <input name="reason" type="text" required placeholder="Reason (required)" style={{ margin: '4px 0' }} />
                        <button className="btn danger sm" formAction={disqualifyCandidate}>Disqualify</button>
                      </details>
                    )}
                    {!editable && c.disqualified && <button className="btn secondary sm" formAction={reinstateCandidate}>Reinstate</button>}
                  </form>
                )}
              </div>
            ))}
            {editable && <AddCandidateForm positionId={p.id} members={members} />}
          </div>
        ))}
        {editable && <AddPositionForm electionId={e.id} />}
      </div>

      {editable && (
        <div className="card">
          <h2>Election details</h2>
          <ElectionForm
            election={{ ...e, starts_at: toLagosInput(e.starts_at), ends_at: toLagosInput(e.ends_at), max_owing: e.max_owing ?? '' }}
          />
        </div>
      )}
    </>
  );
}
