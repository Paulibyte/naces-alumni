'use client';
import { useActionState, useState } from 'react';
import { saveElection } from '@/app/actions/elections';

export default function ElectionForm({ election, positions = [] }) {
  const [state, action, pending] = useActionState(saveElection, null);
  const v = state?.values || election || {};
  const [elig, setElig] = useState(v.eligibility || 'up_to_date');
  return (
    <form action={action}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">{state.ok}</div>}
      {election && <input type="hidden" name="id" value={election.id} />}
      <div className="field">
        <label htmlFor="title">Title</label>
        <input id="title" name="title" type="text" required defaultValue={v.title} placeholder="e.g. 2027 General Election" />
      </div>
      <div className="field">
        <label htmlFor="description">Notes for members (optional)</label>
        <textarea id="description" name="description" defaultValue={v.description || ''} placeholder="Guidelines, tenure of office, etc." />
      </div>
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="starts_at">Voting opens (Nigeria time)</label>
          <input id="starts_at" name="starts_at" type="datetime-local" required defaultValue={v.starts_at} />
        </div>
        <div className="field">
          <label htmlFor="ends_at">Voting closes (Nigeria time)</label>
          <input id="ends_at" name="ends_at" type="datetime-local" required defaultValue={v.ends_at} />
          <div className="hint">Voting stops automatically at this time.</div>
        </div>
      </div>
      <div className="field">
        <label>Who can vote?</label>
        <div className="radio-group" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <label><input type="radio" name="eligibility" value="all" checked={elig === 'all'} onChange={() => setElig('all')} /> All verified members</label>
          <label><input type="radio" name="eligibility" value="up_to_date" checked={elig === 'up_to_date'} onChange={() => setElig('up_to_date')} /> Only financially up-to-date members (owe nothing)</label>
          <label><input type="radio" name="eligibility" value="max_owing" checked={elig === 'max_owing'} onChange={() => setElig('max_owing')} /> Members owing no more than a set amount</label>
        </div>
        {elig === 'max_owing' && (
          <input name="max_owing" type="number" min="0" step="0.01" required defaultValue={v.max_owing ?? ''} placeholder="Maximum amount owed (₦)" style={{ marginTop: 8 }} />
        )}
        <div className="hint">Checked when the member votes, so anyone who clears their dues (confirmed by the Fin Sec) can still vote before closing.</div>
      </div>
      <div className="field">
        <label style={{ fontWeight: 400 }}>
          <input type="checkbox" name="live_results" defaultChecked={!!v.live_results} /> Show running results to members while voting is open
        </label>
        <div className="hint">Leave off (recommended) to keep results hidden until the committee declares them.</div>
      </div>
      {!election && (
        <div className="field">
          <label style={{ fontWeight: 400 }}>
            <input type="checkbox" name="default_positions" defaultChecked={positions.length > 0} /> Start with the standard positions ({positions.join(', ') || 'none set in Settings'})
          </label>
        </div>
      )}
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : election ? 'Save details' : 'Create election'}</button>
    </form>
  );
}
