'use client';
import { useActionState } from 'react';
import { saveMeeting } from '@/app/actions/meetings';

export default function MeetingForm({ meeting }) {
  const [state, action, pending] = useActionState(saveMeeting, null);
  const v = state?.values || meeting || {};
  return (
    <form action={action}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">{state.ok}</div>}
      {meeting && <input type="hidden" name="id" value={meeting.id} />}
      <div className="field">
        <label htmlFor="m_title">Title</label>
        <input id="m_title" name="title" type="text" required defaultValue={v.title} placeholder="e.g. December Board Meeting" />
      </div>
      <div className="grid g3" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="m_start">Date &amp; time (Nigeria time)</label>
          <input id="m_start" name="starts_at" type="datetime-local" required defaultValue={v.starts_at} />
        </div>
        <div className="field">
          <label htmlFor="m_dur">Expected length</label>
          <select id="m_dur" name="duration_min" defaultValue={String(v.duration_min || 60)}>
            {[30, 45, 60, 90, 120, 180, 240].map((m) => (
              <option key={m} value={m}>{m < 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? '' : 's'}`}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="m_aud">Who can attend</label>
          <select id="m_aud" name="audience" defaultValue={v.audience || 'executives'}>
            <option value="executives">Board / executives only</option>
            <option value="all">All members (general meeting)</option>
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="m_agenda">Agenda (optional)</label>
        <textarea id="m_agenda" name="agenda" defaultValue={v.agenda || ''} placeholder={'1. Opening prayer\n2. Reading of last minutes\n3. Financial report\n4. AOB'} style={{ minHeight: 120 }} />
      </div>
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : meeting ? 'Save changes' : 'Schedule meeting'}</button>
    </form>
  );
}
