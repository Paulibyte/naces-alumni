import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { query } from '@/lib/db';
import { getCurrentExcos, getPastExcos, getAppointment, fmtTerm, EXEC_MANAGERS, SUGGESTED_TITLES, SUGGESTED_BODIES } from '@/lib/executives';
import { endTerm, deleteAppointment, moveAppointment, restoreTerm } from '@/app/actions/executives';
import Avatar from '@/app/components/Avatar';
import Collapsible from '@/app/components/Collapsible';
import { AppointmentForm, ElectionImportForm } from './forms';

export const metadata = { title: 'Manage executives' };

function Btn({ action, id, children, extra, cls = 'link-btn' }) {
  return (
    <form action={action} className="inline-form">
      <input type="hidden" name="id" value={id} />
      {extra && Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className={cls}>{children}</button>
    </form>
  );
}

export default async function ManageExecutives({ searchParams }) {
  await requireUser(EXEC_MANAGERS);
  const s = await getSettings();
  if (!s.modules.executives) notFound();
  const sp = await searchParams;
  const editing = sp?.edit ? await getAppointment(Number(sp.edit)) : null;
  const [current, past, { rows: members }, { rows: elections }, { rows: bodies }] = await Promise.all([
    getCurrentExcos(), getPastExcos(),
    query(`SELECT id, full_name, alumni_set FROM users WHERE status = 'approved' ORDER BY full_name`),
    query(`SELECT id, title, declared_at FROM elections WHERE status = 'declared' ORDER BY declared_at DESC NULLS LAST LIMIT 20`),
    query(`SELECT DISTINCT body FROM exco_appointments`),
  ]);
  const bodyList = [...new Set([...SUGGESTED_BODIES, ...bodies.map((b) => b.body)])];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Manage executives</h1>
          <div className="muted">Who holds each position. Members see this on the <Link href="/executives">Executives</Link> page.</div>
        </div>
      </div>
      <div className="alert info small">
        This list is for display. What each officer can <b>do</b> in the portal (confirm payments, publish news…) is still set with their role under <Link href="/admin/members?tab=approved">Members &amp; verification</Link>.
      </div>

      <div className="card" id="form">
        <h2>{editing ? `Edit: ${editing.title} — ${editing.full_name}` : 'Add an officer'}</h2>
        <AppointmentForm key={editing?.id || 'new'} members={members} titles={SUGGESTED_TITLES} bodies={bodyList} editing={editing ? {
          id: editing.id, user_id: editing.user_id, title: editing.title, body: editing.body,
          term_start: editing.term_start ? new Date(editing.term_start).toISOString().slice(0, 10) : '',
          term_end: editing.term_end ? new Date(editing.term_end).toISOString().slice(0, 10) : '',
          message: editing.message || '', show_contact: editing.show_contact,
        } : null} />
        {editing && <p className="small" style={{ marginBottom: 0 }}><Link href="/executives/manage">Cancel editing</Link></p>}
      </div>

      {elections.length > 0 && (
        <Collapsible title="Fill the list from election results">
          <ElectionImportForm elections={elections.map((e) => ({ id: e.id, title: e.title }))} bodies={bodyList} />
        </Collapsible>
      )}

      {current.length === 0 && <div className="card empty">No officers listed yet.</div>}
      {current.map((g) => (
        <div className="card" key={g.body}>
          <h2>{g.body}</h2>
          <div className="table-wrap"><table>
            <thead><tr><th></th><th>Position</th><th>Member</th><th>Term</th><th>Order</th><th></th></tr></thead>
            <tbody>{g.list.map((a, i) => (
              <tr key={a.id}>
                <td style={{ width: 44 }}><Avatar name={a.full_name} thumb={a.photo_thumb} size={36} /></td>
                <td><b>{a.title}</b>{a.message && <div className="small muted">Has a message</div>}
                  {!a.photo_thumb && <div className="small"><Link href={`/executives/${a.id}#staff-edit`}>📷 Upload photo</Link></div>}</td>
                <td>{a.full_name}<div className="small muted">{a.alumni_set}{!a.show_contact && ' · contacts hidden'}</div></td>
                <td className="small">{fmtTerm(a) || '—'}</td>
                <td className="small" style={{ whiteSpace: 'nowrap' }}>
                  {i > 0 && <Btn action={moveAppointment} id={a.id} extra={{ dir: 'up' }}>↑</Btn>}
                  {i < g.list.length - 1 && <Btn action={moveAppointment} id={a.id} extra={{ dir: 'down' }}>↓</Btn>}
                </td>
                <td className="small" style={{ whiteSpace: 'nowrap' }}>
                  <Link href={`/executives/manage?edit=${a.id}#form`}>Edit</Link>
                  <Btn action={endTerm} id={a.id}>End term</Btn>
                  <Btn action={deleteAppointment} id={a.id}>Delete</Btn>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      ))}

      {past.length > 0 && (
        <Collapsible title="Past executives">
          <table><tbody>
            {past.flatMap((t) => t.list.map((a) => (
              <tr key={a.id}>
                <td className="small muted">{t.label}</td><td><b>{a.title}</b> <span className="muted small">{a.body}</span></td><td>{a.full_name}</td>
                <td className="small" style={{ whiteSpace: 'nowrap' }}>
                  <Btn action={restoreTerm} id={a.id}>Make current again</Btn>
                  <Btn action={deleteAppointment} id={a.id}>Delete</Btn>
                </td>
              </tr>
            )))}
          </tbody></table>
        </Collapsible>
      )}
    </>
  );
}
