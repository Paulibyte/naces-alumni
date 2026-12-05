'use client';
import { useActionState, useState } from 'react';
import { castBallot } from '@/app/actions/elections';

export default function BallotForm({ electionId, positions, closes }) {
  const [state, action, pending] = useActionState(castBallot, null);
  const [picks, setPicks] = useState({});
  const [reviewing, setReviewing] = useState(false);
  const done = positions.every((p) => picks[p.id]);
  const nameOf = (p) => (picks[p.id] === 'abstain' ? 'Abstain' : p.candidates.find((c) => String(c.id) === picks[p.id])?.name);

  return (
    <form action={action} className="card ballot">
      <h2>Your ballot</h2>
      <p className="small muted">Choose one contestant per position, or Abstain. You can vote only once and cannot change it afterwards. Voting closes {closes}.</p>
      {state?.error && <div className="alert error">{state.error}</div>}
      <input type="hidden" name="election_id" value={electionId} />

      {positions.map((p) => (
        <fieldset key={p.id} className="ballot-pos" style={reviewing ? { display: 'none' } : undefined}>
          <legend>{p.title}</legend>
          {p.candidates.map((c) => (
            <label key={c.id} className={`check-row ${picks[p.id] === String(c.id) ? 'picked' : ''}`}>
              <input type="radio" name={`pos_${p.id}`} value={c.id} checked={picks[p.id] === String(c.id)}
                onChange={() => setPicks({ ...picks, [p.id]: String(c.id) })} />
              <span className="grow">{c.name}</span>
            </label>
          ))}
          <label className={`check-row ${picks[p.id] === 'abstain' ? 'picked' : ''}`}>
            <input type="radio" name={`pos_${p.id}`} value="abstain" checked={picks[p.id] === 'abstain'}
              onChange={() => setPicks({ ...picks, [p.id]: 'abstain' })} />
            <span className="grow muted">Abstain (no vote for this position)</span>
          </label>
        </fieldset>
      ))}

      {!reviewing ? (
        <>
          {!done && <div className="small muted" style={{ marginBottom: 8 }}>{positions.filter((p) => !picks[p.id]).length} position(s) still to choose.</div>}
          <button type="button" className="btn" disabled={!done} onClick={() => setReviewing(true)}>Review my choices</button>
        </>
      ) : (
        <>
          <div className="alert info">Please confirm. Once you submit, your vote is final.</div>
          <table style={{ marginBottom: 14 }}>
            <tbody>
              {positions.map((p) => (
                <tr key={p.id}><td className="muted">{p.title}</td><td><b>{nameOf(p)}</b></td></tr>
              ))}
            </tbody>
          </table>
          <div className="row-actions">
            <button className="btn" disabled={pending}>{pending ? 'Submitting…' : 'Submit my vote'}</button>
            <button type="button" className="btn secondary" disabled={pending} onClick={() => setReviewing(false)}>Change choices</button>
          </div>
        </>
      )}
    </form>
  );
}
