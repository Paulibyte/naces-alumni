import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { getCurrentExcos, getPastExcos, fmtTerm, EXEC_MANAGERS } from '@/lib/executives';
import Avatar from '@/app/components/Avatar';
import Collapsible from '@/app/components/Collapsible';

export const metadata = { title: 'Executives' };

const waLink = (p) => `https://wa.me/${p.replace(/\D/g, '').replace(/^0/, '234')}`;

function ExcoCard({ a }) {
  return (
    <div className="exco-card">
      <Link href={`/executives/${a.id}`} className="exco-photo"><Avatar name={a.full_name} thumb={a.photo_thumb} size={120} /></Link>
      <div className="exco-title">{a.title}</div>
      <Link href={`/executives/${a.id}`} className="exco-name">{a.full_name}</Link>
      <div className="small muted">{[a.alumni_set, a.occupation].filter(Boolean).join(' · ')}</div>
      {fmtTerm(a) && <div className="small muted">{fmtTerm(a)}</div>}
      {a.show_contact && (a.phone || a.email) && (
        <div className="exco-contact">
          {a.phone && <a href={`tel:${a.phone.replace(/\s/g, '')}`} title="Call">📞</a>}
          {a.phone && <a href={waLink(a.phone)} target="_blank" rel="noreferrer" title="WhatsApp">💬</a>}
          {a.email && <a href={`mailto:${a.email}`} title="Email">✉</a>}
        </div>
      )}
      <Link href={`/executives/${a.id}`} className="btn sm secondary" style={{ marginTop: 8 }}>View profile</Link>
    </div>
  );
}

export default async function Executives() {
  const user = await requireUser();
  const s = await getSettings();
  if (!s.modules.executives) notFound();
  const [current, past] = await Promise.all([getCurrentExcos(), getPastExcos()]);
  const canManage = EXEC_MANAGERS.includes(user.role);
  const lead = current.find((g) => g.body === 'Executive Council')?.list.find((a) => a.message) || null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Executives</h1>
          <div className="muted">The officers who run {s.org_name} — tap anyone to see their profile.</div>
        </div>
        {canManage && <Link href="/executives/manage" className="btn">Manage executives</Link>}
      </div>

      {current.length === 0 ? (
        <div className="card empty">
          The executives have not been listed yet.{canManage && <> <Link href="/executives/manage">Add them now</Link>.</>}
        </div>
      ) : current.map((g) => (
        <section key={g.body} style={{ marginBottom: 22 }}>
          <h2 className="exco-body">{g.body}</h2>
          {g.body === 'Executive Council' && lead && (
            <div className="card exco-message">
              <Avatar name={lead.full_name} thumb={lead.photo_thumb} size={56} />
              <div>
                <div className="small muted">Message from the {lead.title}</div>
                <div className="bio-text">{lead.message.length > 400 ? lead.message.slice(0, 400).replace(/\s+\S*$/, '') + '…' : lead.message}</div>
                {lead.message.length > 400 && <Link href={`/executives/${lead.id}`} className="small">Read more</Link>}
              </div>
            </div>
          )}
          <div className="exco-grid">{g.list.map((a) => <ExcoCard key={a.id} a={a} />)}</div>
        </section>
      ))}

      {past.length > 0 && (
        <Collapsible title={`Past executives (${past.reduce((n, t) => n + t.list.length, 0)})`}>
          {past.map((t) => (
            <div key={t.label} style={{ marginBottom: 14 }}>
              <h3 style={{ margin: '4px 0 8px' }}>{t.label}</h3>
              <div className="past-list">
                {t.list.map((a) => (
                  <Link key={a.id} href={`/executives/${a.id}`} className="past-row">
                    <Avatar name={a.full_name} thumb={a.photo_thumb} size={36} />
                    <span><b>{a.title}</b>{a.body !== 'Executive Council' && <span className="muted"> · {a.body}</span>}<br /><span className="small">{a.full_name}</span></span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </Collapsible>
      )}
    </>
  );
}
