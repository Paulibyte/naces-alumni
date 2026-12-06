'use server';
import { revalidatePath } from 'next/cache';
import { query, audit } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { getSettings, saveSettings, MODULES } from '@/lib/settings';
import { isHex, contrastWithWhite } from '@/lib/theme';
import { saveLogo, removeUpload, hasFile } from '@/lib/uploads';

const str = (v) => (v == null ? '' : String(v).trim());
const lines = (v) => str(v).split('\n').map((l) => l.trim()).filter(Boolean);
const MODES = ['required', 'optional', 'hidden'];

function done(user, section, values) {
  revalidatePath('/', 'layout'); // branding shows on every page
  return audit({ query }, user.id, `settings.${section}`, values).then(() => ({ ok: 'Saved.', at: Date.now() }));
}

export async function saveBranding(_prev, fd) {
  const user = await requireUser(['admin']);
  const s = await getSettings();
  const org_name = str(fd.get('org_name'));
  const short_name = str(fd.get('short_name')).toUpperCase();
  const tagline = str(fd.get('tagline'));
  const primary_color = str(fd.get('primary_color')).toLowerCase();
  const accent_color = str(fd.get('accent_color')).toLowerCase();
  if (org_name.length < 2 || org_name.length > 60) return { error: 'Name must be 2–60 characters.' };
  if (!short_name || short_name.length > 6) return { error: 'Short name must be 1–6 letters (it appears inside the round badge).' };
  if (tagline.length > 90) return { error: 'Tagline is too long (90 characters max).' };
  if (!isHex(primary_color) || !isHex(accent_color)) return { error: 'Choose valid colours.' };
  // White text sits on these colours (menu, buttons, badges), so they must be dark enough to read
  if (contrastWithWhite(primary_color) < 4.5) return { error: 'The main colour is too light — white menu text on it would be hard to read. Pick a darker shade.' };
  if (contrastWithWhite(accent_color) < 2.5) return { error: 'The accent colour is too light for the white text on badges. Pick a darker shade.' };

  const values = { org_name, short_name, tagline, primary_color, accent_color };
  const logo = fd.get('logo');
  if (hasFile(logo)) {
    try {
      values.logo_path = await saveLogo(logo);
    } catch (e) {
      return { error: e.message };
    }
    if (s.logo_path) await removeUpload(s.logo_path);
  } else if (fd.get('remove_logo') === 'on' && s.logo_path) {
    await removeUpload(s.logo_path);
    values.logo_path = null;
  }
  await saveSettings(values, user.id);
  return done(user, 'branding', values);
}

export async function saveRegistration(_prev, fd) {
  const user = await requireUser(['admin']);
  const group_label = str(fd.get('group_label')) || 'Group';
  const dept_label = str(fd.get('dept_label')) || 'Department';
  const idno_label = str(fd.get('idno_label')) || 'Membership number';
  const dept_mode = MODES.includes(str(fd.get('dept_mode'))) ? str(fd.get('dept_mode')) : 'optional';
  const idno_mode = MODES.includes(str(fd.get('idno_mode'))) ? str(fd.get('idno_mode')) : 'optional';
  const name_hint = str(fd.get('name_hint'));
  const help_contact = str(fd.get('help_contact'));

  // One group per line. "Old name => New name" renames the group for members already in it.
  const groups = [];
  const renames = [];
  for (const l of lines(fd.get('groups'))) {
    const [from, to] = l.split('=>').map((x) => x.trim());
    if (to !== undefined) {
      if (!from || !to) return { error: `Can't understand “${l}”. Use: Old name => New name` };
      renames.push([from, to]);
      groups.push(to);
    } else groups.push(from);
  }
  if (new Set(groups.map((g) => g.toLowerCase())).size !== groups.length) return { error: 'Each group must appear only once.' };
  if (groups.some((g) => g.length > 60)) return { error: 'Group names must be under 60 characters.' };

  for (const [from, to] of renames) await query('UPDATE users SET alumni_set=$1 WHERE alumni_set=$2', [to, from]);
  const values = { group_label, groups, dept_label, dept_mode, idno_label, idno_mode, name_hint, help_contact };
  await saveSettings(values, user.id);
  await done(user, 'registration', { ...values, renames });
  const { rows } = groups.length
    ? await query(`SELECT alumni_set, COUNT(*)::int AS n FROM users WHERE alumni_set IS NOT NULL AND NOT (alumni_set = ANY($1::text[])) GROUP BY 1`, [groups])
    : { rows: [] };
  return {
    ok: renames.length ? `Saved. Renamed ${renames.length} group${renames.length === 1 ? '' : 's'} for existing members.` : 'Saved.',
    warn: rows.length ? `Some members are still in groups no longer on the list: ${rows.map((r) => `${r.alumni_set} (${r.n})`).join(', ')}. Use “Old => New” to move them.` : null,
    at: Date.now(),
  };
}

export async function savePayments(_prev, fd) {
  const user = await requireUser(['admin']);
  const bank_name = str(fd.get('bank_name'));
  const account_name = str(fd.get('account_name'));
  const account_number = str(fd.get('account_number')).replace(/\s+/g, '');
  const order_prefix = str(fd.get('order_prefix')).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (account_number && !/^\d{6,20}$/.test(account_number)) return { error: 'Account number should be digits only.' };
  if (!order_prefix || order_prefix.length > 8) return { error: 'Order prefix must be 1–8 letters or numbers.' };
  const values = { bank_name, account_name, account_number, order_prefix };
  await saveSettings(values, user.id);
  return done(user, 'payments', values);
}

export async function saveElectionDefaults(_prev, fd) {
  const user = await requireUser(['admin']);
  const positions = lines(fd.get('positions'));
  if (new Set(positions.map((p) => p.toLowerCase())).size !== positions.length) return { error: 'Each position must appear only once.' };
  await saveSettings({ positions }, user.id);
  return done(user, 'elections', { positions });
}

export async function saveModules(_prev, fd) {
  const user = await requireUser(['admin']);
  const modules = Object.fromEntries(Object.keys(MODULES).map((k) => [k, fd.get(`m_${k}`) === 'on']));
  await saveSettings({ modules }, user.id);
  return done(user, 'modules', modules);
}
