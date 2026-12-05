import { revalidatePath } from 'next/cache';
import { getCurrentUser, isLibrarian } from '@/lib/auth';
import { query, audit } from '@/lib/db';
import { savePhoto, hasFile, PHOTO_MAX_BYTES } from '@/lib/uploads';

// One photo per request, so large batches upload one by one with progress (and no huge single request).
export async function POST(req, { params }) {
  const user = await getCurrentUser();
  if (!isLibrarian(user)) return Response.json({ error: 'Not allowed' }, { status: 403 });
  const albumId = Number((await params).id);
  const { rows } = await query('SELECT id, cover_photo_id FROM albums WHERE id=$1', [albumId]);
  if (!rows[0]) return Response.json({ error: 'Album not found' }, { status: 404 });
  if (Number(req.headers.get('content-length') || 0) > PHOTO_MAX_BYTES + 100_000)
    return Response.json({ error: 'Photo is too large (max 12 MB).' }, { status: 413 });

  let file;
  try {
    file = (await req.formData()).get('photo');
  } catch {
    return Response.json({ error: 'Upload failed. Try again.' }, { status: 400 });
  }
  if (!hasFile(file)) return Response.json({ error: 'No photo received.' }, { status: 400 });
  let saved;
  try {
    saved = await savePhoto(Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    return Response.json({ error: e.message || 'Could not read this image.' }, { status: 400 });
  }
  const { rows: [p] } = await query(
    `INSERT INTO photos (album_id, path, thumb_path, width, height, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [albumId, saved.path, saved.thumb, saved.width, saved.height, user.id]
  );
  if (!rows[0].cover_photo_id) await query('UPDATE albums SET cover_photo_id=$1 WHERE id=$2', [p.id, albumId]);
  await audit({ query }, user.id, 'library.photo.upload', { album_id: albumId, photo_id: p.id });
  revalidatePath(`/library/albums/${albumId}`);
  revalidatePath('/library/albums');
  return Response.json({ id: p.id });
}
