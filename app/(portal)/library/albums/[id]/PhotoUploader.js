'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

// Uploads photos one at a time so a big batch works on slow connections, with progress and per-file errors.
export default function PhotoUploader({ albumId }) {
  const router = useRouter();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [errors, setErrors] = useState([]);
  const [finished, setFinished] = useState(null);

  async function start() {
    const files = Array.from(input.current?.files || []);
    if (!files.length) return;
    setBusy(true); setDone(0); setTotal(files.length); setErrors([]); setFinished(null);
    const errs = [];
    let ok = 0;
    for (const f of files) {
      const body = new FormData();
      body.append('photo', f);
      try {
        const res = await fetch(`/api/library/albums/${albumId}/photos`, { method: 'POST', body });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) errs.push(`${f.name}: ${data.error || 'upload failed'}`);
        else ok++;
      } catch {
        errs.push(`${f.name}: network problem — try this one again`);
      }
      setDone((d) => d + 1);
    }
    setErrors(errs);
    setFinished(ok);
    setBusy(false);
    input.current.value = '';
    router.refresh();
  }

  return (
    <div>
      <label htmlFor="photo_files"><b>Add photos</b></label>
      <div className="row-actions">
        <input id="photo_files" ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} style={{ flex: 1, minWidth: 220 }} />
        <button type="button" className="btn" onClick={start} disabled={busy}>{busy ? `Uploading ${done}/${total}…` : 'Upload'}</button>
      </div>
      <div className="hint">Select many photos at once (JPG, PNG or WEBP, up to 12 MB each). They are resized for fast viewing and location data is removed.</div>
      {busy && <div className="bar" style={{ marginTop: 8 }}><div className="win" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>}
      {finished !== null && <div className="alert ok" style={{ marginTop: 8 }}>{finished} photo{finished === 1 ? '' : 's'} added.</div>}
      {errors.length > 0 && (
        <div className="alert error" style={{ marginTop: 8 }}>
          {errors.length} not uploaded:
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
