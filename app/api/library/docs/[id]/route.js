import fs from 'fs/promises';
import { getCurrentUser, isExecutive } from '@/lib/auth';
import { query } from '@/lib/db';
import { resolveUpload, DOC_MIME } from '@/lib/uploads';

// Download (or view, with ?view=1) a library document. Executive-only documents are hidden from members.
export async function GET(req, { params }) {
  const user = await getCurrentUser();
  if (!user) return new Response('Not signed in', { status: 401 });
  const id = Number((await params).id);
  const { rows } = await query('SELECT * FROM documents WHERE id=$1', [id]);
  const d = rows[0];
  if (!d || (d.visibility === 'executives' && !isExecutive(user))) return new Response('Not found', { status: 404 });
  const abs = resolveUpload(d.file_path);
  let buf;
  try {
    buf = await fs.readFile(abs);
  } catch {
    return new Response('File missing', { status: 404 });
  }
  const view = new URL(req.url).searchParams.get('view') === '1' && ['pdf', 'jpg', 'jpeg', 'png'].includes(d.file_ext);
  if (!view) await query('UPDATE documents SET downloads = downloads + 1 WHERE id=$1', [id]);
  const safe = d.file_name.replace(/[^\w.\- ()]/g, '_');
  return new Response(buf, {
    headers: {
      'Content-Type': DOC_MIME[d.file_ext] || 'application/octet-stream',
      'Content-Disposition': `${view ? 'inline' : 'attachment'}; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(d.file_name)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
