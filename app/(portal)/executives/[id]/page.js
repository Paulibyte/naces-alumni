import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { getAppointment, getOfficesOf, fmtTerm } from '@/lib/executives';
import { getMemberProfile } from '@/lib/directory';
import { fmtDate } from '@/lib/format';
import ProfileView from '@/app/components/ProfileView';
import StaffProfileEditor from '@/app/components/StaffProfileEditor';

export default async function ExcoProfile({ params }) {
  const viewer = await requireUser();
  const s = await getSettings();
  if (!s.modules.executives) notFound();
  const a = await getAppointment(Number((await params).id));
  if (!a) notFound();
  // Officers are shown to members even if they hid themselves from the directory, and with their contacts if allowed
  const m = await getMemberProfile(a.user_id, viewer, { force: true, showContact: a.show_contact && !a.ended_at });
  if (!m) notFound();
  const offices = await getOfficesOf(a.user_id);
  const term = fmtTerm(a);

  return (
    <div style={{ maxWidth: 820 }}>
      <div className="small" style={{ marginBottom: 10 }}><Link href="/executives">← Executives</Link></div>
      <div className={`card exco-banner ${a.ended_at ? 'past' : ''}`}>
        <div className="spot-label">{a.ended_at ? 'Past executive' : a.body}</div>
        <h2 style={{ margin: '2px 0' }}>{a.title}</h2>
        <div className="small muted">
          {term}{a.ended_at && !a.term_end ? ` · served until ${fmtDate(a.ended_at)}` : ''}
          {a.election_id && <> · elected (<Link href={`/elections/${a.election_id}`}>see results</Link>)</>}
        </div>
        {a.message && (
          <div style={{ marginTop: 12 }}>
            <div className="small muted">Message from the {a.title}</div>
            <div className="bio-text">{a.message}</div>
          </div>
        )}
      </div>
      <ProfileView m={m} s={s} offices={offices.filter((o) => o.id !== a.id)} />
      {m.staff && !m.self && <StaffProfileEditor member={{ id: m.id, full_name: m.full_name, photo_thumb: m.photo_thumb, bio: m.bio, occupation: m.occupation, location: m.location }} />}
    </div>
  );
}
