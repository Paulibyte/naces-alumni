import Link from 'next/link';
import { requireUser, isLibrarian, isExecutive } from '@/lib/auth';
import { query } from '@/lib/db';
import { fmtDate } from '@/lib/format';
import { deleteDocument } from '@/app/actions/library';
import { LibraryTabs, DOC_CATEGORIES, fileSize } from './tabs';
import UploadDocForm from './UploadDocForm';
import Collapsible from '@/app/components/Collapsible';

const ICON = { pdf: 'PDF', doc: 'DOC', docx: 'DOC', xls: 'XLS', xlsx: 'XLS', ppt: 'PPT', pptx: 'PPT', jpg: 'IMG', jpeg: 'IMG', png: 'IMG' };

export default async function Library({ searchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const cat = DOC_CATEGORIES[sp?.cat] ? sp.cat : null;
  const q = (sp?.q || '').toString().trim().slice(0, 100);
  const exec = isExecutive(user);
  const { rows: docs } = await query(
    `SELECT d.*, u.full_name AS uploader FROM documents d LEFT JOIN users u ON u.id=d.uploaded_by
      WHERE ($1::text IS NULL OR d.category=$1)
        AND ($2 = '' OR d.title ILIKE '%' || $2 || '%' OR d.description ILIKE '%' || $2 || '%')
        AND (d.visibility='all' OR $3)
      ORDER BY COALESCE(d.doc_date, d.created_at::date) DESC, d.id DESC`,
    [cat, q, exec]
  );
  const { rows: counts } = await query(
    `SELECT category, COUNT(*)::int AS n FROM documents WHERE visibility='all' OR $1 GROUP BY category`,
    [exec]
  );
  const count = Object.fromEntries(counts.map((c) => [c.category, c.n]));
  const total = counts.reduce((s, c) => s + c.n, 0);
  const canManage = isLibrarian(user);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Archive &amp; Library</h1>
          <div className="muted">The association&apos;s constitution, minutes, reports and forms, plus photos from our events.</div>
        </div>
      </div>
      <LibraryTabs active="docs" />

      {canManage && (
        <Collapsible title="Upload a document" defaultOpen={total === 0}>
          <UploadDocForm categories={DOC_CATEGORIES} />
        </Collapsible>
      )}

      <div className="lib-layout">
        <nav className="card lib-cats">
          <Link href="/library" className={!cat ? 'active' : ''}>All documents <span>{total}</span></Link>
          {Object.entries(DOC_CATEGORIES).map(([k, l]) => (
            <Link key={k} href={`/library?cat=${k}`} className={cat === k ? 'active' : ''}>{l} <span>{count[k] || 0}</span></Link>
          ))}
        </nav>
        <div className="card" style={{ minWidth: 0 }}>
          <form className="row-actions" style={{ marginBottom: 12 }}>
            {cat && <input type="hidden" name="cat" value={cat} />}
            <input type="text" name="q" defaultValue={q} placeholder="Search documents…" style={{ flex: 1, minWidth: 180 }} />
            <button className="btn secondary sm">Search</button>
            {q && <Link href={cat ? `/library?cat=${cat}` : '/library'} className="small">Clear</Link>}
          </form>
          {docs.length === 0 && <div className="empty">{q ? `Nothing matches “${q}”.` : 'No documents here yet.'}</div>}
          {docs.map((d) => (
            <div key={d.id} className="doc-row">
              <div className={`doc-icon t-${ICON[d.file_ext]}`}>{ICON[d.file_ext]}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{d.title}</b>
                {d.visibility === 'executives' && <span className="badge b-neutral" style={{ marginLeft: 6 }}>Executives only</span>}
                {d.description && <div className="small muted">{d.description}</div>}
                <div className="small muted">
                  {DOC_CATEGORIES[d.category]}
                  {d.doc_date && ` · ${fmtDate(d.doc_date)}`} · {fileSize(d.file_size)} · {d.downloads} download{d.downloads === 1 ? '' : 's'}
                  {canManage && ` · uploaded by ${d.uploader}`}
                </div>
              </div>
              <div className="row-actions" style={{ flexShrink: 0 }}>
                {['pdf', 'jpg', 'jpeg', 'png'].includes(d.file_ext) && (
                  <a className="btn secondary sm" href={`/api/library/docs/${d.id}?view=1`} target="_blank">View</a>
                )}
                <a className="btn sm" href={`/api/library/docs/${d.id}`}>Download</a>
                {canManage && (
                  <details className="small">
                    <summary className="muted">Delete</summary>
                    <form action={deleteDocument}>
                      <input type="hidden" name="id" value={d.id} />
                      <button className="btn danger sm" style={{ marginTop: 4 }}>Delete file</button>
                    </form>
                  </details>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
