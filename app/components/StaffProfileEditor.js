'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { staffSetMemberPhoto, staffSaveMemberBio } from '@/app/actions/directory';

const submitWith = (action) => (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); };

/** Admin / PRO / Secretary: upload a photo and write the biography for a member who can't do it themselves. */
export default function StaffProfileEditor({ member }) {
  const [ps, photoAction, photoPending] = useActionState(staffSetMemberPhoto, null);
  const [bs, bioAction, bioPending] = useActionState(staffSaveMemberBio, null);
  const ref = useRef(null);
  const v = bs?.values || member;
  const [bio, setBio] = useState(v.bio || '');
  useEffect(() => { if (ps?.ok) ref.current?.reset(); }, [ps]);
  const first = member.full_name.split(' ').slice(-1)[0];
  return (
    <div className="card" id="staff-edit">
      <h2>Update {first}’s profile</h2>
      <p className="small muted" style={{ marginTop: 0 }}>For members who can’t do it themselves — e.g. send you a photo on WhatsApp. Changes are recorded in the audit log.</p>
      <form onSubmit={submitWith(photoAction)} ref={ref}>
        {ps?.error && <div className="alert error">{ps.error}</div>}
        {ps?.ok && <div className="alert ok">Photo saved.</div>}
        <div className="field">
          <label htmlFor="staff_photo">{member.photo_thumb ? 'Replace their photo' : 'Upload their photo'}</label>
          <input id="staff_photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required />
        </div>
        <input type="hidden" name="member_id" value={member.id} />
        <button className="btn sm" disabled={photoPending}>{photoPending ? 'Uploading…' : 'Save photo'}</button>
      </form>
      <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '16px 0' }} />
      <form onSubmit={submitWith(bioAction)} key={bs?.at || 'b'}>
        {bs?.error && <div className="alert error">{bs.error}</div>}
        {bs?.ok && <div className="alert ok">Biography saved.</div>}
        <input type="hidden" name="member_id" value={member.id} />
        <div className="grid g2" style={{ gap: 12 }}>
          <div className="field"><label htmlFor="staff_occ">Occupation / job</label><input id="staff_occ" name="occupation" maxLength={120} defaultValue={v.occupation || ''} /></div>
          <div className="field"><label htmlFor="staff_loc">Where they live</label><input id="staff_loc" name="location" maxLength={120} defaultValue={v.location || ''} /></div>
        </div>
        <div className="field">
          <label htmlFor="staff_bio">Biography</label>
          <textarea id="staff_bio" name="bio" maxLength={3000} value={bio} onChange={(e) => setBio(e.target.value)} style={{ minHeight: 120 }} />
          <div className="hint">{bio.length} / 3000</div>
        </div>
        <button className="btn sm" disabled={bioPending}>{bioPending ? 'Saving…' : 'Save biography'}</button>
      </form>
    </div>
  );
}
