'use client';
import { useCallback, useEffect, useState } from 'react';
import { setAlbumCover, deletePhoto } from '@/app/actions/library';

export default function Gallery({ photos, canManage, coverId, albumTitle }) {
  const [open, setOpen] = useState(null); // index of photo being viewed
  const close = useCallback(() => setOpen(null), []);
  const step = useCallback((d) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length)), [photos.length]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close, step]);

  // Keep the viewer valid if a photo is deleted while open
  useEffect(() => { if (open !== null && open >= photos.length) setOpen(photos.length ? photos.length - 1 : null); }, [photos.length, open]);

  const p = open !== null ? photos[open] : null;
  return (
    <>
      <div className="photo-grid">
        {photos.map((ph, i) => (
          <button key={ph.id} className="photo-thumb" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/files/${ph.thumb_path}`} alt={ph.caption || ''} loading="lazy" />
            {ph.id === coverId && canManage && <span className="badge b-confirmed cover-tag">Cover</span>}
          </button>
        ))}
      </div>

      {p && (
        <div className="lightbox" onClick={close} role="dialog" aria-label={albumTitle}>
          <div className="lb-top" onClick={(e) => e.stopPropagation()}>
            <span>{open + 1} / {photos.length}</span>
            <div className="row-actions">
              <a className="btn secondary sm" href={`/api/files/${p.path}`} download={`naces-photo-${p.id}.jpg`}>Download</a>
              {canManage && (
                <>
                  {p.id !== coverId && (
                    <form action={setAlbumCover} className="inline-form">
                      <input type="hidden" name="photo_id" value={p.id} />
                      <button className="btn secondary sm">Make album cover</button>
                    </form>
                  )}
                  <form action={deletePhoto} className="inline-form" onSubmit={(e) => { if (!confirm('Delete this photo?')) e.preventDefault(); }}>
                    <input type="hidden" name="photo_id" value={p.id} />
                    <button className="btn danger sm">Delete</button>
                  </form>
                </>
              )}
              <button className="btn secondary sm" onClick={close}>Close ✕</button>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="lb-img" src={`/api/files/${p.path}`} alt={p.caption || ''} onClick={(e) => e.stopPropagation()} />
          {photos.length > 1 && (
            <>
              <button className="lb-nav prev" onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Previous">‹</button>
              <button className="lb-nav next" onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Next">›</button>
            </>
          )}
        </div>
      )}
    </>
  );
}
