'use client';
import { startTransition, useActionState, useEffect, useRef } from 'react';
import { saveAppointment, importFromElection } from '@/app/actions/executives';

const submitWith = (action) => (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); };

export function AppointmentForm({ members, titles, bodies, editing }) {
  const [state, action, pending] = useActionState(saveAppointment, null);
  const v = state?.error ? state.values : editing || { body: 'Executive Council', show_contact: true };
  const ref = useRef(null);
  useEffect(() => { if (state?.ok && !editing) ref.current?.reset(); }, [state, editing]);
  return (
    <form onSubmit={submitWith(action)} ref={ref} key={state?.error ? 'e' + JSON.stringify(state.values) : 'f'}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">{state.message}</div>}
      {editing && <input type="hidden" name="id" value={editing.id} />}
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="x_title">Position</label>
          <input id="x_title" name="title" list="x_titles" required maxLength={80} defaultValue={v.title || ''} placeholder="e.g. President" />
          <datalist id="x_titles">{titles.map((t) => <option key={t} value={t} />)}</datalist>
        </div>
        <div className="field">
          <label htmlFor="x_user">Member</label>
          <select id="x_user" name="user_id" required defaultValue={v.user_id || ''}>
            <option value="">Choose a member…</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}{m.alumni_set ? ` (${m.alumni_set})` : ''}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="x_body">Group</label>
          <input id="x_body" name="body" list="x_bodies" maxLength={80} defaultValue={v.body || 'Executive Council'} />
          <datalist id="x_bodies">{bodies.map((b) => <option key={b} value={b} />)}</datalist>
          <div className="hint">e.g. Executive Council, Board of Trustees, Electoral Committee</div>
        </div>
        <div className="grid g2" style={{ gap: 8 }}>
          <div className="field"><label htmlFor="x_start">Term starts</label><input id="x_start" name="term_start" type="date" defaultValue={v.term_start || ''} /></div>
          <div className="field"><label htmlFor="x_end">Term ends</label><input id="x_end" name="term_end" type="date" defaultValue={v.term_end || ''} /></div>
        </div>
      </div>
      <div className="field">
        <label htmlFor="x_msg">Message to members (optional)</label>
        <textarea id="x_msg" name="message" maxLength={1500} defaultValue={v.message || ''} style={{ minHeight: 80 }}
          placeholder="e.g. a welcome message from the President, or this officer's duties" />
      </div>
      <label style={{ fontWeight: 400, display: 'block', marginBottom: 12 }}>
        <input type="checkbox" name="show_contact" defaultChecked={v.show_contact !== false} /> Show this officer’s phone and email to members
      </label>
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : editing ? 'Save changes' : 'Add officer'}</button>
    </form>
  );
}

export function ElectionImportForm({ elections, bodies }) {
  const [state, action, pending] = useActionState(importFromElection, null);
  return (
    <form onSubmit={submitWith(action)}>
      <p className="small" style={{ marginTop: 0 }}>Each winner is added to the list. Whoever held that position before is moved to <b>Past executives</b>. Positions with a tie or no votes are skipped.</p>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && (
        <div className="alert ok">
          {state.added.length ? <>Added: {state.added.join('; ')}.</> : 'Nobody new to add.'}
          {state.ended > 0 && <> {state.ended} previous officer{state.ended === 1 ? '' : 's'} moved to Past executives.</>}
          {state.skipped.length > 0 && <div className="small">Skipped: {state.skipped.join('; ')}</div>}
        </div>
      )}
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="ie_el">Election</label>
          <select id="ie_el" name="election_id" required>{elections.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</select></div>
        <div className="field"><label htmlFor="ie_body">Group</label>
          <input id="ie_body" name="body" list="ie_bodies" defaultValue="Executive Council" />
          <datalist id="ie_bodies">{bodies.map((b) => <option key={b} value={b} />)}</datalist></div>
        <div className="field"><label htmlFor="ie_end">Term ends (optional)</label><input id="ie_end" name="term_end" type="date" /></div>
      </div>
      <button className="btn" disabled={pending}>{pending ? 'Adding…' : 'Add the winners'}</button>
    </form>
  );
}
