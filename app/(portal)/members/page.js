import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser, ROLE_LABELS } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { query } from '@/lib/db';
import { listMembers, directoryCounts, getSpotlight } from '@/lib/directory';
import Avatar from '@/app/components/Avatar';
import Spotlight from '@/app/components/Spotlight';

export const metadata = { title: 'Members' };

export default async function Directory({ searchParams }) {
  const user = await requireUser();
  const s = await getSettings();
  if (!s.modules.directory) notFound();
  const sp = await searchParams;
  const q = String(sp?.q || '').trim().slice(0, 80);
  const group = s.groups.includes(sp?.group) ? sp.group : '';
  const withPhoto = sp?.photos === '1';
  const [members, counts, spot, me] = await Promise.all([
    listMembers({ q, group, withPhoto }), directoryCounts(), getSpotlight(),
    query('SELECT photo_thumb, bio, in_directory FROM users WHERE id = $1', [user.id]).then((r) => r.rows[0]),
  ]);
  const canManage = ['admin', 'publicity'].includes(user.role);
  const link = (extra) => {
    const p = new URLSearchParams({ ...(q && { q }), ...(group && { group }), ...(withPhoto && { photos: '1' }), ...extra });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    const str = p.toString();
    return `/members${str ? `?${str}` : ''}`;
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Members</h1>
          <div className="muted">{counts.listed} members · {counts.with_photo} with photos · {counts.with_bio} with biographies</div>
        </div>
        <Link href="/members/edit" className="btn">{me?.photo_thumb && me?.bio ? 'Edit my profile' : 'Add my photo & bio'}</Link>
      </div>

      {me && !me.in_directory && (
        <div className="alert info">You have hidden yourself from the directory. Other members can’t see your profile. <Link href="/members/edit">Change this</Link></div>
      )}
      {me?.in_directory && (!me.photo_thumb || !me.bio) && (
        <div className="alert info">Help members know you: <Link href="/members/edit">add {!me.photo_thumb && !me.bio ? 'your photo and a short biography' : !me.photo_thumb ? 'your photo' : 'a short biography'}</Link>.</div>
      )}

      {spot && !q && !group && !withPhoto && <Spotlight s={spot} canManage={canManage} />}

      <form className="row-actions" style={{ marginBottom: 10 }}>
        {group && <input type="hidden" name="group" value={group} />}
        {withPhoto && <input type="hidden" name="photos" value="1" />}
        <input type="search" name="q" defaultValue={q} placeholder="Search name, occupation or town" style={{ maxWidth: 300 }} />
        <button className="btn secondary sm">Search</button>
        {q && <Link href={link({ q: '' })} className="small">Clear</Link>}
      </form>
      <div className="chips" style={{ marginBottom: 14 }}>
        {s.groups.length > 0 && (
          <>
            <Link href={link({ group: '' })} className={`chip ${!group ? 'on' : ''}`}>All {s.group_label.toLowerCase()}s</Link>
            {s.groups.map((g) => <Link key={g} href={link({ group: g })} className={`chip ${group === g ? 'on' : ''}`}>{g}</Link>)}
          </>
        )}
        <Link href={link({ photos: withPhoto ? '' : '1' })} className={`chip ${withPhoto ? 'on' : ''}`}>With photos</Link>
      </div>

      {members.length === 0 ? (
        <div className="card empty">No members found{q ? ` for “${q}”` : ''}.</div>
      ) : (
        <div className="member-grid">
          {members.map((m) => (
            <Link key={m.id} href={`/members/${m.id}`} className="member-card">
              <Avatar name={m.full_name} thumb={m.photo_thumb} size={84} />
              <div className="mc-name">{m.full_name}</div>
              <div className="small muted">{[m.alumni_set, m.role !== 'member' ? ROLE_LABELS[m.role] : null].filter(Boolean).join(' · ')}</div>
              {m.occupation && <div className="small">{m.occupation}</div>}
              {m.location && <div className="small muted">📍 {m.location}</div>}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
