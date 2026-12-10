import Link from 'next/link';
import Avatar from './Avatar';
import { endSpotlight } from '@/app/actions/directory';

/** The member chosen by the PRO/Admin, shown on the dashboard and at the top of the directory. */
export default function Spotlight({ s, canManage }) {
  return (
    <div className="card spotlight">
      <Link href={`/members/${s.user_id}`} className="spot-photo">
        <Avatar name={s.full_name} thumb={s.photo_thumb} size={120} />
      </Link>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div className="spot-label">★ Member spotlight</div>
        <h2 style={{ margin: '2px 0 4px' }}><Link href={`/members/${s.user_id}`}>{s.full_name}</Link></h2>
        <div className="small muted">{[s.alumni_set, s.occupation, s.location].filter(Boolean).join(' · ')}</div>
        {s.note && <p style={{ margin: '8px 0 4px', fontWeight: 600 }}>{s.note}</p>}
        {s.bio && <p className="small" style={{ margin: '6px 0' }}>{s.bio.length > 260 ? s.bio.slice(0, 260).replace(/\s+\S*$/, '') + '…' : s.bio}</p>}
        <div className="row-actions" style={{ marginTop: 6 }}>
          <Link href={`/members/${s.user_id}`} className="btn sm secondary">Read full profile</Link>
          {canManage && (
            <form action={endSpotlight}><button className="link-btn">End spotlight</button></form>
          )}
        </div>
      </div>
    </div>
  );
}
