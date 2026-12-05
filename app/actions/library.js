'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { query, audit } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { saveDocument, removeUpload } from '@/lib/uploads';

const LIB = ['secretary', 'publicity', 'admin'];
const CATS = ['constitution', 'minutes', 'financial', 'reports', 'forms', 'other'];
const str = (v) => (v == null ? '' : String(v).trim());

/* ---------------- Documents ---------------- */

export async function uploadDocument(_prev, fd) {
  const user = await requireUser(LIB);
  const title = str(fd.get('title'));
  const description = str(fd.get('description')) || null;
  const category = str(fd.get('category'));
  const docDate = str(fd.get('doc_date')) || null;
  const visibility = str(fd.get('visibility')) === 'executives' ? 'executives' : 'all';
  if (title.length < 3) return { error: 'Give the document a title.' };
  if (!CATS.includes(category)) return { error: 'Choose a category.' };
  if (docDate && !/^\d{4}-\d{2}-\d{2}$/.test(docDate)) return { error: 'Invalid date.' };

  let f;
  try {
    f = await saveDocument(fd.get('file'));
  } catch (e) {
    return { error: e.message };
  }
  const { rows } = await query(
    `INSERT INTO documents (title, description, category, doc_date, visibility, file_path, file_name, file_ext, file_size, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [title, description, category, docDate, visibility, f.path, f.name, f.ext, f.size, user.id]
  );
  await audit({ query }, user.id, 'library.doc.upload', { document_id: rows[0].id, title });
  revalidatePath('/library');
  return { ok: `“${title}” uploaded.`, at: Date.now() };
}

export async function deleteDocument(fd) {
  const user = await requireUser(LIB);
  const id = Number(fd.get('id'));
  const { rows } = await query('DELETE FROM documents WHERE id=$1 RETURNING title, file_path', [id]);
  if (!rows[0]) return;
  await removeUpload(rows[0].file_path);
  await audit({ query }, user.id, 'library.doc.delete', { document_id: id, title: rows[0].title });
  revalidatePath('/library');
}

/* ---------------- Albums ---------------- */

export async function saveAlbum(_prev, fd) {
  const user = await requireUser(LIB);
  const id = Number(fd.get('id')) || null;
  const title = str(fd.get('title'));
  const description = str(fd.get('description')) || null;
  const eventDate = str(fd.get('event_date')) || null;
  if (title.length < 3) return { error: 'Give the album a title, e.g. “2026 AGM, Owerri”.' };
  if (eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return { error: 'Invalid date.' };
  if (id) {
    await query('UPDATE albums SET title=$1, description=$2, event_date=$3 WHERE id=$4', [title, description, eventDate, id]);
    revalidatePath(`/library/albums/${id}`);
    revalidatePath('/library/albums');
    return { ok: 'Album updated.' };
  }
  const { rows } = await query(
    'INSERT INTO albums (title, description, event_date, created_by) VALUES ($1,$2,$3,$4) RETURNING id',
    [title, description, eventDate, user.id]
  );
  await audit({ query }, user.id, 'library.album.create', { album_id: rows[0].id, title });
  revalidatePath('/library/albums');
  redirect(`/library/albums/${rows[0].id}`);
}

export async function deleteAlbum(fd) {
  const user = await requireUser(LIB);
  const id = Number(fd.get('id'));
  const { rows: photos } = await query('SELECT path, thumb_path FROM photos WHERE album_id=$1', [id]);
  const { rows } = await query('DELETE FROM albums WHERE id=$1 RETURNING title', [id]);
  if (!rows[0]) return;
  for (const p of photos) {
    await removeUpload(p.path);
    await removeUpload(p.thumb_path);
  }
  await audit({ query }, user.id, 'library.album.delete', { album_id: id, title: rows[0].title, photos: photos.length });
  revalidatePath('/library/albums');
  redirect('/library/albums?deleted=1');
}

export async function setAlbumCover(fd) {
  await requireUser(LIB);
  const photoId = Number(fd.get('photo_id'));
  const { rows } = await query(
    'UPDATE albums SET cover_photo_id=$1 WHERE id=(SELECT album_id FROM photos WHERE id=$1) RETURNING id',
    [photoId]
  );
  if (rows[0]) {
    revalidatePath(`/library/albums/${rows[0].id}`);
    revalidatePath('/library/albums');
  }
}

export async function deletePhoto(fd) {
  const user = await requireUser(LIB);
  const id = Number(fd.get('photo_id'));
  const { rows } = await query('DELETE FROM photos WHERE id=$1 RETURNING album_id, path, thumb_path', [id]);
  if (!rows[0]) return;
  await removeUpload(rows[0].path);
  await removeUpload(rows[0].thumb_path);
  await audit({ query }, user.id, 'library.photo.delete', { photo_id: id, album_id: rows[0].album_id });
  revalidatePath(`/library/albums/${rows[0].album_id}`);
  revalidatePath('/library/albums');
}
