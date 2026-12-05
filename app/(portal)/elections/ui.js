// Shared election display pieces (server components)
import { PHASE_LABELS } from '@/lib/elections';

const PHASE_CLASS = { draft: 'b-neutral', upcoming: 'b-announce', open: 'b-confirmed', closed: 'b-pending', declared: 'b-news' };

export function PhaseBadge({ phase }) {
  return <span className={`badge ${PHASE_CLASS[phase]}`}>{PHASE_LABELS[phase]}</span>;
}

export function CandidateAvatar({ c, size = 56 }) {
  if (c.photo_path) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/files/${c.photo_path}`} alt="" className="avatar" style={{ width: size, height: size }} />;
  }
  const initials = c.full_name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return <div className="avatar avatar-initials" style={{ width: size, height: size, fontSize: size / 2.8 }}>{initials}</div>;
}

export function ResultsTable({ results, declared }) {
  return (
    <>
      {results.positions.map((p) => (
        <div key={p.id} className="result-block">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>{p.title}</h3>
            {p.winner && <span className="badge b-confirmed">{declared ? 'Winner' : 'Leading'}: {p.winner.full_name}</span>}
            {p.tie && <span className="badge b-pending">Tie: {p.tie.map((t) => t.full_name).join(' & ')}</span>}
          </div>
          {p.rows.map((r) => (
            <div key={r.id} className="bar-row">
              <div className="bar-label">
                <span>{r.full_name}{p.winner?.id === r.id && declared ? ' ✓' : ''}</span>
                <span className="num">{r.votes} · {r.pct}%</span>
              </div>
              <div className="bar"><div style={{ width: `${r.pct}%` }} className={p.winner?.id === r.id ? 'win' : ''} /></div>
            </div>
          ))}
          <div className="small muted">{p.valid} valid vote{p.valid === 1 ? '' : 's'}{p.abstained ? ` · ${p.abstained} abstained` : ''}</div>
        </div>
      ))}
    </>
  );
}
