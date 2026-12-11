import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { getMemberProfile, getSpotlight } from '@/lib/directory';
import ProfileView from '@/app/components/ProfileView';
import { getOfficesOf } from '@/lib/executives';
import { moderateProfile } from '@/app/actions/directory';
import SpotlightForm from './SpotlightForm';
import StaffProfileEditor from '@/app/components/StaffProfileEditor';

export default async function MemberProfile({ params }) {
  const viewer = await requireUser();
  const s = await getSettings();
  if (!s.modules.directory) notFound();
  const m = await getMemberProfile(Number((await params).id), viewer);
  if (!m) notFound();
  const spot = m.moderator ? await getSpotlight() : null;
  const offices = s.modules.executives ? await getOfficesOf(m.id) : [];
  return (
    <div style={{ maxWidth: 820 }}>
      <div className="small" style={{ marginBottom: 10 }}><Link href="/members">← Members</Link></div>
      {!m.in_directory && <div className="alert info">{m.self ? 'You are hidden from the directory — only you and the moderators can see this page.' : 'This member has hidden their profile from the directory.'}</div>}

      <ProfileView m={m} s={s} offices={offices} />

      {m.staff && !m.self && <StaffProfileEditor member={{ id: m.id, full_name: m.full_name, photo_thumb: m.photo_thumb, bio: m.bio, occupation: m.occupation, location: m.location }} />}

      {m.moderator && !m.self && (
        <div className="card">
          <h2>For the PRO / Administrator</h2>
          <SpotlightForm memberId={m.id} current={spot?.user_id === m.id ? spot : null} disabled={!m.in_directory} />
          {(m.photo_path || m.bio) && (
            <div className="row-actions" style={{ marginTop: 14 }}>
              <span className="small muted">Remove unsuitable content:</span>
              {m.photo_path && (
                <form action={moderateProfile}><input type="hidden" name="member_id" value={m.id} /><input type="hidden" name="what" value="photo" /><button className="btn sm danger">Remove profile photo</button></form>
              )}
              {m.bio && (
                <form action={moderateProfile}><input type="hidden" name="member_id" value={m.id} /><input type="hidden" name="what" value="bio" /><button className="btn sm danger">Remove biography</button></form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
