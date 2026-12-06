import Link from 'next/link';
import { requireUser, isLibrarian } from '@/lib/auth';
import { query } from '@/lib/db';
import { fmtDate } from '@/lib/format';
import { LibraryTabs } from '../tabs';
import AlbumForm from './AlbumForm';
import Collapsible from '@/app/components/Collapsible';

export default async function Albums({ searchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const { rows: albums } = await query(
    `SELECT a.*, p.thumb_path AS cover, (SELECT COUNT(*) FROM photos x WHERE x.album_id=a.id)::int AS photos
       FROM albums a LEFT JOIN photos p ON p.id=a.cover_photo_id
      ORDER BY COALESCE(a.event_date, a.created_at::date) DESC, a.id DESC`
  );
  const canManage = isLibrarian(user);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Archive &amp; Library</h1>
          <div className="muted">Photos from our reunions, meetings and events.</div>
        </div>
      </div>
      <LibraryTabs active="albums" />
      {sp?.deleted && <div className="alert ok">Album deleted.</div>}
      {canManage && (
        <Collapsible title="New album" defaultOpen={albums.length === 0}>
          <AlbumForm />
        </Collapsible>
      )}
      {albums.length === 0 && <div className="card empty">No photo albums yet.</div>}
      <div className="album-grid">
        {albums.map((a) => (
          <Link key={a.id} href={`/library/albums/${a.id}`} className="album-card">
            {a.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/files/${a.cover}`} alt="" loading="lazy" />
            ) : (
              <div className="album-empty">No photos yet</div>
            )}
            <div className="album-info">
              <b>{a.title}</b>
              <div className="small muted">{a.event_date ? fmtDate(a.event_date) + ' · ' : ''}{a.photos} photo{a.photos === 1 ? '' : 's'}</div>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
