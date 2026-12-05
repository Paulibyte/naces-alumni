'use client';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { endMeeting } from '@/app/actions/meetings';

export default function EndMeetingButton({ meetingId, onEnded, className = 'btn danger sm', label = 'End meeting for everyone' }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      onClick={() => {
        if (!confirm('End this meeting for everyone? Nobody will be able to rejoin.')) return;
        start(async () => {
          const fd = new FormData();
          fd.set('id', meetingId);
          await endMeeting(fd);
          if (onEnded) onEnded();
          else router.refresh();
        });
      }}
    >
      {pending ? 'Ending…' : label}
    </button>
  );
}
