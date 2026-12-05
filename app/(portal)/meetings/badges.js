import { phaseOf, PHASE_LABELS } from '@/lib/meetings';

const BADGE = { upcoming: 'b-announce', open: 'b-confirmed', ended: 'b-neutral', cancelled: 'b-rejected' };

export function MeetingBadges({ m }) {
  const phase = phaseOf(m);
  return (
    <>
      <span className={`badge ${BADGE[phase]}`}>{PHASE_LABELS[phase]}</span>{' '}
      <span className={`badge ${m.audience === 'executives' ? 'b-news' : 'b-neutral'}`}>
        {m.audience === 'executives' ? 'Board / executives' : 'All members'}
      </span>
    </>
  );
}

