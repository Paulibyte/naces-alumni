'use client';
import '@livekit/components-styles';
import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LiveKitRoom, VideoConference, useLocalParticipant, useParticipants } from '@livekit/components-react';
import { RoomEvent, Track } from 'livekit-client';
import { hostLowerHand, hostMute, hostRemove } from '@/app/actions/meetings';
import EndMeetingButton from '@/app/(portal)/meetings/[id]/EndMeetingButton';

export default function MeetingRoom({ token, serverUrl, meetingId, title, isHost, myIdentity, orgName }) {
  const router = useRouter();
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const wasConnected = useRef(false);
  const leave = () => router.push(`/meetings/${meetingId}?left=1`);
  // Only leave the page when a real session ends; a failed connection shows the error with a retry instead.
  const onDisconnected = () => {
    if (wasConnected.current) leave();
  };
  return (
    <div className="meeting-shell" data-lk-theme="default">
      <div className="meeting-bar">
        <b>{title}</b>
        <span className="small" style={{ opacity: 0.7 }}>{orgName} · {isHost ? 'You are a host' : 'Participant'}</span>
      </div>
      {error && (
        <div className="alert error" style={{ margin: 8, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{error}</span>
          <button className="btn sm" onClick={() => { setError(null); setAttempt((a) => a + 1); }}>Try again</button>
          <button className="btn secondary sm" onClick={leave}>Leave</button>
        </div>
      )}
      <LiveKitRoom
        key={attempt}
        token={token}
        serverUrl={serverUrl}
        connect
        audio={false}
        video={false}
        options={{ adaptiveStream: true, dynacast: true }}
        onConnected={() => { wasConnected.current = true; setError(null); }}
        onDisconnected={onDisconnected}
        onError={(e) => setError(`Connection problem: ${e.message}. Check your internet, then try again.`)}
        style={{ flex: 1, minHeight: 0 }}
      >
        <VideoConference />
        <HandsAndHost meetingId={meetingId} isHost={isHost} myIdentity={myIdentity} onEnded={leave} />
      </LiveKitRoom>
    </div>
  );
}

const ATTR_EVENTS = [
  RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.ParticipantAttributesChanged,
  RoomEvent.TrackPublished, RoomEvent.TrackUnpublished, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted,
  RoomEvent.ConnectionStateChanged,
];

/** Raise-hand button for everyone, plus a people panel with host controls. */
function HandsAndHost({ meetingId, isHost, myIdentity, onEnded }) {
  const { localParticipant } = useLocalParticipant();
  const participants = useParticipants({ updateOnlyOn: ATTR_EVENTS });
  const [panel, setPanel] = useState(false);
  const [busy, setBusy] = useState(null);

  const myHand = localParticipant?.attributes?.hand;
  const raised = useMemo(
    () => participants.filter((p) => p.attributes?.hand).sort((a, b) => Number(a.attributes.hand) - Number(b.attributes.hand)),
    [participants]
  );

  const toggleHand = () => localParticipant.setAttributes({ hand: myHand ? '' : String(Date.now()) }).catch(() => {});
  const run = async (key, fn) => {
    setBusy(key);
    try { await fn(); } finally { setBusy(null); }
  };

  return (
    <>
      <div className="hand-dock">
        <button className={`lk-button ${myHand ? 'hand-up' : ''}`} onClick={toggleHand} title="Raise or lower your hand">
          ✋ {myHand ? 'Lower hand' : 'Raise hand'}
        </button>
        <button className="lk-button" onClick={() => setPanel(!panel)}>
          👥 People ({participants.length}){raised.length > 0 && <span className="hand-count">✋ {raised.length}</span>}
        </button>
      </div>

      {panel && (
        <div className="people-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <b>People ({participants.length})</b>
            <button className="lk-button" onClick={() => setPanel(false)}>✕</button>
          </div>
          {raised.length > 0 && (
            <>
              <div className="pp-label">Hands raised (in order)</div>
              {raised.map((p, i) => (
                <div key={p.identity} className="pp-row">
                  <span>{i + 1}. ✋ {p.name || p.identity}{p.identity === myIdentity ? ' (you)' : ''}</span>
                  {isHost && (
                    <button className="lk-button sm" disabled={busy === `h${p.identity}`}
                      onClick={() => run(`h${p.identity}`, () => hostLowerHand(meetingId, p.identity))}>Lower</button>
                  )}
                </div>
              ))}
            </>
          )}
          <div className="pp-label">In the meeting</div>
          {participants.map((p) => {
            const mic = p.getTrackPublication(Track.Source.Microphone);
            const micOn = mic && !mic.isMuted;
            const me = p.identity === myIdentity;
            return (
              <div key={p.identity} className="pp-row">
                <span>
                  {micOn ? '🎙️' : '🔇'} {p.name || p.identity}{me ? ' (you)' : ''}
                  {p.attributes?.host && <span className="pp-host">host</span>}
                </span>
                {isHost && !me && (
                  <span style={{ display: 'flex', gap: 4 }}>
                    {micOn && (
                      <button className="lk-button sm" disabled={busy === `m${p.identity}`}
                        onClick={() => run(`m${p.identity}`, () => hostMute(meetingId, p.identity, mic.trackSid))}>Mute</button>
                    )}
                    <button className="lk-button sm danger" disabled={busy === `r${p.identity}`}
                      onClick={() => { if (confirm(`Remove ${p.name} from the meeting?`)) run(`r${p.identity}`, () => hostRemove(meetingId, p.identity)); }}>Remove</button>
                  </span>
                )}
              </div>
            );
          })}
          {isHost && (
            <div style={{ marginTop: 14 }}>
              <EndMeetingButton meetingId={meetingId} onEnded={onEnded} className="lk-button danger" label="End meeting for everyone" />
            </div>
          )}
        </div>
      )}
    </>
  );
}
