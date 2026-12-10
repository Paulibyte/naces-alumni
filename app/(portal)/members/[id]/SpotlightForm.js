'use client';
import { startTransition, useActionState } from 'react';
import { setSpotlight } from '@/app/actions/directory';

export default function SpotlightForm({ memberId, current, disabled }) {
  const [state, action, pending] = useActionState(setSpotlight, null);
  const submit = (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); };
  return (
    <form onSubmit={submit}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">This member is now in the spotlight on everyone’s dashboard.</div>}
      {current && !state?.ok && <div className="alert info">This member is in the spotlight now{current.ends_on ? ` (until ${current.ends_on})` : ''}.</div>}
      <input type="hidden" name="member_id" value={memberId} />
      <div className="grid g2" style={{ gap: 10 }}>
        <div className="field"><label htmlFor="sp_note">Spotlight note (optional)</label>
          <input id="sp_note" name="note" maxLength={300} placeholder="e.g. Congratulations on your promotion!" /></div>
        <div className="field"><label htmlFor="sp_end">Show until (optional)</label>
          <input id="sp_end" name="ends_on" type="date" min={new Date().toISOString().slice(0, 10)} /></div>
      </div>
      <button className="btn sm" disabled={pending || disabled}>{pending ? 'Saving…' : current ? 'Update spotlight' : '★ Put in member spotlight'}</button>
      {disabled && <span className="small muted" style={{ marginLeft: 8 }}>Hidden members can’t be featured.</span>}
    </form>
  );
}
