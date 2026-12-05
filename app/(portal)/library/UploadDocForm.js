'use client';
import { useActionState, useEffect, useRef } from 'react';
import { uploadDocument } from '@/app/actions/library';

export default function UploadDocForm({ categories }) {
  const [state, action, pending] = useActionState(uploadDocument, null);
  const ref = useRef(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return (
    <form action={action} ref={ref}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">{state.ok}</div>}
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="doc_title">Title</label>
          <input id="doc_title" name="title" type="text" required placeholder="e.g. Minutes of the AGM, December 2026" />
        </div>
        <div className="field">
          <label htmlFor="doc_cat">Category</label>
          <select id="doc_cat" name="category" defaultValue="minutes">
            {Object.entries(categories).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="doc_desc">Short description (optional)</label>
        <input id="doc_desc" name="description" type="text" />
      </div>
      <div className="grid g3" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="doc_file">File</label>
          <input id="doc_file" name="file" type="file" required accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png" />
          <div className="hint">PDF, Word, Excel, PowerPoint or image. Max 20 MB.</div>
        </div>
        <div className="field">
          <label htmlFor="doc_date">Date of document (optional)</label>
          <input id="doc_date" name="doc_date" type="date" />
          <div className="hint">e.g. the meeting date for minutes.</div>
        </div>
        <div className="field">
          <label htmlFor="doc_vis">Who can see it</label>
          <select id="doc_vis" name="visibility" defaultValue="all">
            <option value="all">All members</option>
            <option value="executives">Executives only</option>
          </select>
        </div>
      </div>
      <button className="btn" disabled={pending}>{pending ? 'Uploading…' : 'Upload document'}</button>
    </form>
  );
}
