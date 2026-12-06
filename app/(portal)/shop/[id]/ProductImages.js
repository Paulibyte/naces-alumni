'use client';
import { useState } from 'react';

export default function ProductImages({ images }) {
  const [i, setI] = useState(0);
  if (!images.length) return <div className="card album-empty" style={{ aspectRatio: '1' }}>No picture</div>;
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/files/${images[i].path}`} alt="" className="product-main" />
      {images.length > 1 && (
        <div className="row-actions" style={{ marginTop: 8 }}>
          {images.map((im, k) => (
            <button key={im.id} type="button" onClick={() => setI(k)} className={`thumb-btn ${k === i ? 'on' : ''}`} aria-label={`Picture ${k + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/files/${im.thumb_path}`} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
