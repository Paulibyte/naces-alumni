import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { query } from '@/lib/db';
import { MAX_MEMBER_PHOTOS } from '@/lib/directory';
import Avatar from '@/app/components/Avatar';
import { removeMyPhoto, deleteMemberPhoto } from '@/app/actions/directory';
import { PhotoForm, BioForm, AddPhotoForm } from './forms';

export const metadata = { title: 'Edit my profile' };

export default async function EditMyProfile() {
  const user = await requireUser();
  const s = await getSettings();
  if (!s.modules.directory && !s.modules.executives) notFound();
  const { rows: [me] } = await query(
    `SELECT full_name, email, phone, photo_thumb, bio, occupation, location, in_directory, show_phone, show_email
       FROM users WHERE id = $1`, [user.id]
  );
  const { rows: photos } = await query('SELECT id, thumb, caption FROM member_photos WHERE user_id = $1 ORDER BY created_at', [user.id]);

  return (
    <div style={{ maxWidth: 760 }}>
      <div className="page-head">
        <div>
          <h1>Edit my profile</h1>
          <div className="muted">Your photo and biography appear in the members directory{s.modules.executives ? ' and, if you hold an office, on the Executives page' : ''}.{s.modules.directory && <> <Link href={`/members/${user.id}`}>View my profile</Link></>}</div>
        </div>
      </div>

      <div className="card" id="my-photo">
        <h2>Profile photo</h2>
        <div className="profile-head">
          <Avatar name={me.full_name} thumb={me.photo_thumb} size={110} />
          <div style={{ flex: 1, minWidth: 220 }}>
            <PhotoForm hasPhoto={!!me.photo_thumb} />
            {me.photo_thumb && (
              <form action={removeMyPhoto} style={{ marginTop: 8 }}><button className="link-btn">Remove my photo</button></form>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <h2>About me</h2>
        <BioForm values={{ bio: me.bio || '', occupation: me.occupation || '', location: me.location || '',
          in_directory: me.in_directory, show_phone: me.show_phone, show_email: me.show_email }}
          hasEmail={!!me.email} hasPhone={!!me.phone} />
        <p className="small muted" style={{ marginBottom: 0 }}>Your phone number, email and {s.group_label.toLowerCase()} are changed on <Link href="/account/profile">My details</Link>.</p>
      </div>

      <div className="card">
        <h2>My photos <span className="muted small">({photos.length} of {MAX_MEMBER_PHOTOS})</span></h2>
        <p className="small muted" style={{ marginTop: 0 }}>Share a few photos on your profile — graduation, family, work, events.</p>
        {photos.length > 0 && (
          <div className="photo-strip" style={{ marginBottom: 14 }}>
            {photos.map((p) => (
              <figure key={p.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/${p.thumb}`} alt={p.caption || 'My photo'} />
                {p.caption && <figcaption>{p.caption}</figcaption>}
                <form action={deleteMemberPhoto}><input type="hidden" name="id" value={p.id} /><button className="link-btn">Delete</button></form>
              </figure>
            ))}
          </div>
        )}
        {photos.length < MAX_MEMBER_PHOTOS ? <AddPhotoForm /> : <p className="small muted">You have the maximum number of photos. Delete one to add another.</p>}
      </div>
    </div>
  );
}
