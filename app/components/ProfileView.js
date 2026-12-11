import Link from 'next/link';
import { ROLE_LABELS } from '@/lib/auth';
import { fmtDate } from '@/lib/format';
import Avatar from './Avatar';
import { deleteMemberPhoto } from '@/app/actions/directory';

/** A member's profile: photo, contacts, biography, details and photos. Used by Members and Executives. */
export default function ProfileView({ m, s, offices = [], extraHead = null }) {
  const wa = m.phone ? m.phone.replace(/\D/g, '').replace(/^0/, '234') : '';
  const details = [
    [s.group_label, m.alumni_set],
    [s.dept_label, s.dept_mode !== 'hidden' ? m.department : null],
    ['Occupation', m.occupation],
    ['Lives in', m.location],
    ['Role', m.role !== 'member' ? ROLE_LABELS[m.role] : null],
  ].filter(([, v]) => v);

  return (
    <>
      <div className="card">
        <div className="profile-head">
          <div className="avatar-col">
          {m.photo_path ? (
              <a href={`/api/files/${m.photo_path}`} target="_blank" rel="noreferrer" title="View full photo">
                <Avatar name={m.full_name} thumb={m.photo_thumb} size={150} />
              </a>
            ) : <Avatar name={m.full_name} size={150} />}
            {m.self && (
              <Link href="/members/edit#my-photo" className={`btn sm ${m.photo_thumb ? 'secondary' : ''} photo-btn`}>📷 {m.photo_thumb ? 'Change photo' : 'Add your photo'}</Link>
            )}
            {!m.self && m.staff && (
              <a href="#staff-edit" className="btn sm secondary photo-btn">📷 {m.photo_thumb ? 'Replace photo' : 'Upload photo'}</a>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <h1 style={{ margin: '0 0 4px' }}>{m.full_name}</h1>
            <div className="muted">{[m.alumni_set, m.occupation].filter(Boolean).join(' · ')}</div>
            {offices.length > 0 && (
              <div className="chips" style={{ marginTop: 8 }}>
                {offices.map((o) => <Link key={o.id} href={`/executives/${o.id}`} className="chip on">★ {o.title}{o.body !== 'Executive Council' ? ` · ${o.body}` : ''}</Link>)}
              </div>
            )}
            {extraHead}
            {(m.phone || m.email) && (
              <div className="row-actions" style={{ marginTop: 12 }}>
                {m.phone && <a className="btn sm secondary" href={`tel:${m.phone.replace(/\s/g, '')}`}>📞 {m.phone}</a>}
                {wa && !m.self && <a className="btn sm secondary" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">WhatsApp</a>}
                {m.email && <a className="btn sm secondary" href={`mailto:${m.email}`}>✉ {m.email}</a>}
              </div>
            )}
            {m.self && <div style={{ marginTop: 12 }}><Link href="/members/edit" className="btn sm secondary">Edit my photo &amp; biography</Link></div>}
          </div>
        </div>
      </div>

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2>Biography</h2>
          {m.bio ? (
            <>
              <div className="bio-text">{m.bio}</div>
              {m.bio_updated_at && <div className="small muted" style={{ marginTop: 10 }}>Updated {fmtDate(m.bio_updated_at)}</div>}
            </>
          ) : (
            <p className="muted">{m.self ? <>You haven’t written a biography yet. <Link href="/members/edit">Add one</Link>.</> : 'No biography yet.'}</p>
          )}
        </div>
        <div className="card">
          <h2>Details</h2>
          {details.length ? (
            <dl className="detail-list">{details.flatMap(([k, v]) => [<dt key={k + 't'}>{k}</dt>, <dd key={k + 'd'}>{v}</dd>])}</dl>
          ) : <p className="muted small">No details shared.</p>}
          <div className="small muted" style={{ marginTop: 10 }}>Member on the portal since {fmtDate(m.created_at)}</div>
        </div>
      </div>

      {m.photos.length > 0 && (
        <div className="card">
          <h2>Photos</h2>
          <div className="photo-strip">
            {m.photos.map((p) => (
              <figure key={p.id}>
                <a href={`/api/files/${p.path}`} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/files/${p.thumb}`} alt={p.caption || `Photo of ${m.full_name}`} loading="lazy" />
                </a>
                {p.caption && <figcaption>{p.caption}</figcaption>}
                {(m.self || m.moderator) && (
                  <form action={deleteMemberPhoto}><input type="hidden" name="id" value={p.id} /><button className="link-btn">Delete</button></form>
                )}
              </figure>
            ))}
          </div>
        </div>
      )}

    </>
  );
}
