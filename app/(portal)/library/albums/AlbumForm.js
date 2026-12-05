'use client';
import { useActionState } from 'react';
import { saveAlbum } from '@/app/actions/library';

export default function AlbumForm({ album }) {
  const [state, action, pending] = useActionState(saveAlbum, null);
  return (
    <form action={action}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">{state.ok}</div>}
      {album && <input type="hidden" name="id" value={album.id} />}
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="al_title">Album title</label>
          <input id="al_title" name="title" type="text" required defaultValue={album?.title} placeholder="e.g. 20th Anniversary Reunion, Owerri" />
        </div>
        <div className="field">
          <label htmlFor="al_date">Event date (optional)</label>
          <input id="al_date" name="event_date" type="date" defaultValue={album?.event_date || ''} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="al_desc">Description (optional)</label>
        <input id="al_desc" name="description" type="text" defaultValue={album?.description || ''} />
      </div>
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : album ? 'Save album' : 'Create album'}</button>
    </form>
  );
}
