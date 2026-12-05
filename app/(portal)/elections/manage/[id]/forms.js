'use client';
import { useActionState, useEffect, useRef, useState } from 'react';
import { addPosition, addCandidate } from '@/app/actions/elections';

export function AddPositionForm({ electionId }) {
  const [state, action, pending] = useActionState(addPosition, null);
  const ref = useRef(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return (
    <form action={action} ref={ref} className="row-actions" style={{ marginTop: 8 }}>
      <input type="hidden" name="election_id" value={electionId} />
      <input name="title" type="text" placeholder="Add a position, e.g. Assistant Secretary" required style={{ flex: 1, minWidth: 220 }} />
      <button className="btn secondary sm" disabled={pending}>Add position</button>
      {state?.error && <div className="alert error" style={{ width: '100%', margin: 0 }}>{state.error}</div>}
    </form>
  );
}

export function AddCandidateForm({ positionId, members }) {
  const [state, action, pending] = useActionState(addCandidate, null);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => { if (state?.ok) { ref.current?.reset(); setOpen(false); } }, [state]);
  return (
    <div style={{ marginTop: 8 }}>
      {state?.ok && <div className="alert ok">{state.ok}</div>}
      {!open ? (
        <button type="button" className="btn secondary sm" onClick={() => setOpen(true)}>+ Add contestant</button>
      ) : (
        <form action={action} ref={ref} className="add-cand">
          {state?.error && <div className="alert error">{state.error}</div>}
          <input type="hidden" name="position_id" value={positionId} />
          <div className="field">
            <label>Member</label>
            <select name="user_id" required defaultValue="">
              <option value="" disabled>Choose a verified member…</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Manifesto (optional)</label>
            <textarea name="manifesto" placeholder="What the contestant promises members" />
          </div>
          <div className="field">
            <label>Photo (optional)</label>
            <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
          </div>
          <div className="row-actions">
            <button className="btn sm" disabled={pending}>{pending ? 'Adding…' : 'Add contestant'}</button>
            <button type="button" className="btn secondary sm" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
