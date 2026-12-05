import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser, isElectoral } from '@/lib/auth';
import {
  getElection, getResults, phaseOf, fmtDateTime, eligibilityText, checkEligibility, hasVoted,
} from '@/lib/elections';
import PostBody from '@/app/components/PostBody';
import { PhaseBadge, CandidateAvatar, ResultsTable } from '../ui';
import BallotForm from './BallotForm';

export default async function ElectionPage({ params, searchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const e = await getElection(Number((await params).id));
  if (!e || (e.status === 'draft' && !isElectoral(user))) notFound();
  const phase = phaseOf(e);
  const votedAt = await hasVoted(e.id, user.id);
  const elig = phase === 'open' && !votedAt ? await checkEligibility(e, user.id) : null;
  const showResults = phase === 'declared' || (e.live_results && ['open', 'closed'].includes(phase));
  const results = showResults || phase === 'closed' ? await getResults(e) : null;

  const ballotPositions = e.positions.map((p) => ({
    id: p.id,
    title: p.title,
    candidates: p.candidates.filter((c) => !c.disqualified).map((c) => ({ id: c.id, name: c.full_name, photo: c.photo_path })),
  }));

  return (
    <div style={{ maxWidth: 860 }}>
      <div className="small" style={{ marginBottom: 10 }}><Link href="/elections">← Elections</Link></div>
      <div className="page-head">
        <div>
          <PhaseBadge phase={phase} />
          <h1 style={{ marginTop: 6 }}>{e.title}</h1>
          <div className="muted small">
            Voting: {fmtDateTime(e.starts_at)} – {fmtDateTime(e.closed_at || e.ends_at)} (Nigeria time)
            {e.closed_at && ' · closed early by the Electoral Committee'}
          </div>
          <div className="muted small">{eligibilityText(e)}</div>
        </div>
        {isElectoral(user) && <Link className="btn secondary" href={`/elections/manage/${e.id}`}>Manage</Link>}
      </div>
      {e.description && <div className="card"><PostBody text={e.description} /></div>}

      {sp?.voted && <div className="alert ok">Thank you — your vote has been recorded. Your choices are secret.</div>}

      {phase === 'upcoming' && <div className="alert info">Voting opens {fmtDateTime(e.starts_at)}. Meet the contestants below.</div>}
      {phase === 'open' && votedAt && !sp?.voted && <div className="alert ok">You voted on {fmtDateTime(votedAt)}. Your choices are secret.</div>}
      {phase === 'open' && !votedAt && elig && !elig.ok && (
        <div className="alert error">
          {elig.reason} <Link href="/pay"><b>Make a payment</b></Link> — once the Financial Secretary confirms it, come back to vote before {fmtDateTime(e.ends_at)}.
        </div>
      )}
      {phase === 'open' && !votedAt && elig?.ok && (
        <BallotForm electionId={e.id} positions={ballotPositions} closes={fmtDateTime(e.ends_at)} />
      )}

      {phase === 'closed' && !showResults && (
        <div className="alert info">
          Voting has closed. {results.ballots} member{results.ballots === 1 ? '' : 's'} voted. Results will appear here once the Electoral Committee declares them.
        </div>
      )}

      {showResults && (
        <div className="card">
          <h2>{phase === 'declared' ? 'Final results' : 'Live results (not final)'}</h2>
          <p className="small muted">
            {results.ballots} member{results.ballots === 1 ? '' : 's'} voted.
            {phase === 'declared' && ` Declared ${fmtDateTime(e.declared_at)}.`}
          </p>
          <ResultsTable results={results} declared={phase === 'declared'} />
        </div>
      )}

      <div className="card">
        <h2>Contestants</h2>
        {e.positions.map((p) => (
          <div key={p.id} className="result-block">
            <h3>{p.title}</h3>
            {p.candidates.length === 0 && <div className="small muted">No contestants.</div>}
            <div className="cand-grid">
              {p.candidates.map((c) => (
                <div key={c.id} className="cand" style={c.disqualified ? { opacity: 0.5 } : undefined}>
                  <CandidateAvatar c={c} />
                  <div style={{ minWidth: 0 }}>
                    <b>{c.full_name}</b>
                    <div className="small muted">{c.department}</div>
                    {c.disqualified && <div className="small" style={{ color: 'var(--red)' }}>Withdrawn / disqualified{c.disq_reason ? `: ${c.disq_reason}` : ''}</div>}
                    {c.manifesto && (
                      <details className="small" style={{ marginTop: 4 }}>
                        <summary>Manifesto</summary>
                        <PostBody text={c.manifesto} />
                      </details>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
