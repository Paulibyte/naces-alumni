import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser, isLibrarian } from '@/lib/auth';
import { query } from '@/lib/db';
import { fmtDate } from '@/lib/format';
import { deleteAlbum } from '@/app/actions/library';
import AlbumForm from '../AlbumForm';
import PhotoUploader from './PhotoUploader';
import Gallery from './Gallery';

export default async function AlbumPage({ params }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const { rows } = await query('SELECT * FROM albums WHERE id=$1', [id]);
  const album = rows[0];
  if (!album) notFound();
  const { rows: photos } = await query(
    'SELECT id, path, thumb_path, width, height, caption FROM photos WHERE album_id=$1 ORDER BY created_at, id',
    [id]
  );
  const canManage = isLibrarian(user);

  return (
    <>
      <div className="small"><Link href="/library/albums">← Photo albums</Link></div>
      <div className="page-head">
        <div>
          <h1>{album.title}</h1>
          <div className="muted">{album.event_date ? `${fmtDate(album.event_date)} · ` : ''}{photos.length} photo{photos.length === 1 ? '' : 's'}</div>
          {album.description && <div className="muted small">{album.description}</div>}
        </div>
      </div>

      {canManage && (
        <div className="card">
          <PhotoUploader albumId={id} />
          <details style={{ marginTop: 12 }}>
            <summary className="small muted">Edit album details / delete album</summary>
            <div style={{ marginTop: 10 }}><AlbumForm album={album} /></div>
            <form action={deleteAlbum} style={{ marginTop: 12 }}>
              <input type="hidden" name="id" value={id} />
              <button className="btn danger sm">Delete this album and all {photos.length} photos</button>
            </form>
          </details>
        </div>
      )}

      {photos.length === 0 ? (
        <div className="card empty">No photos in this album yet.</div>
      ) : (
        <Gallery photos={photos} canManage={canManage} coverId={album.cover_photo_id} albumTitle={album.title} />
      )}
    </>
  );
}
