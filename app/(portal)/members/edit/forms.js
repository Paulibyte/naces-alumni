'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { uploadMyPhoto, saveMyBio, addMemberPhoto } from '@/app/actions/directory';

const submitWith = (action) => (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); };

export function PhotoForm({ hasPhoto }) {
  const [state, action, pending] = useActionState(uploadMyPhoto, null);
  const ref = useRef(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return (
    <form onSubmit={submitWith(action)} ref={ref}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">Photo saved.</div>}
      <div className="field">
        <label htmlFor="photo">{hasPhoto ? 'Change photo' : 'Upload a photo'}</label>
        <input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required />
        <div className="hint">A clear photo of your face works best. JPG or PNG, up to 12 MB. It is cropped to a circle.</div>
      </div>
      <button className="btn sm" disabled={pending}>{pending ? 'Uploading…' : 'Save photo'}</button>
    </form>
  );
}

export function BioForm({ values, hasEmail, hasPhone }) {
  const [state, action, pending] = useActionState(saveMyBio, null);
  const v = state?.values || values;
  const [bio, setBio] = useState(v.bio);
  return (
    <form onSubmit={submitWith(action)} key={state?.at || 'b'}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">Saved.</div>}
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="occupation">Occupation / job</label>
          <input id="occupation" name="occupation" maxLength={120} defaultValue={v.occupation} placeholder="e.g. Civil Engineer, Ministry of Works" /></div>
        <div className="field"><label htmlFor="location">Where you live</label>
          <input id="location" name="location" maxLength={120} defaultValue={v.location} placeholder="e.g. Owerri, Imo State" /></div>
      </div>
      <div className="field">
        <label htmlFor="bio">Short biography</label>
        <textarea id="bio" name="bio" maxLength={3000} value={bio} onChange={(e) => setBio(e.target.value)} style={{ minHeight: 160 }}
          placeholder="Tell members about yourself: your course and set at school, what you do now, family, achievements, hobbies…" />
        <div className="hint">{bio.length} / 3000 characters</div>
      </div>
      <fieldset className="privacy">
        <legend>Privacy</legend>
        <label><input type="checkbox" name="in_directory" defaultChecked={v.in_directory} /> Show me in the members directory</label>
        <label><input type="checkbox" name="show_phone" defaultChecked={v.show_phone} disabled={!hasPhone} /> Show my phone number to members{!hasPhone && ' (add a phone number first)'}</label>
        <label><input type="checkbox" name="show_email" defaultChecked={v.show_email} disabled={!hasEmail} /> Show my email to members{!hasEmail && ' (add an email first)'}</label>
      </fieldset>
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
    </form>
  );
}

export function AddPhotoForm() {
  const [state, action, pending] = useActionState(addMemberPhoto, null);
  const ref = useRef(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return (
    <form onSubmit={submitWith(action)} ref={ref}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">Photo added.</div>}
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="mphoto">Photo</label><input id="mphoto" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required /></div>
        <div className="field"><label htmlFor="caption">Caption (optional)</label><input id="caption" name="caption" maxLength={200} placeholder="e.g. Our HND graduation, 2008" /></div>
      </div>
      <button className="btn sm" disabled={pending}>{pending ? 'Uploading…' : 'Add photo'}</button>
    </form>
  );
}
