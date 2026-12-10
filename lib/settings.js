import { cache } from 'react';
import { query } from './db';

export const MODULES = {
  news: 'Announcements & News',
  directory: 'Members directory (photos & biographies)',
  executives: 'Executives page (officers & their profiles)',
  elections: 'Elections',
  meetings: 'Meetings (video)',
  library: 'Archive & Library',
  shop: 'Shop',
  savings: 'Savings scheme',
  treasury: 'Association account (balance & withdrawals)',
};

/** Neutral defaults for a brand-new association. Anything saved in Admin → Settings overrides these. */
export const DEFAULTS = {
  org_name: 'Our Association',
  short_name: 'ASSOC',
  tagline: 'Members portal',
  logo_path: null,
  primary_color: '#0f5132',
  accent_color: '#b8860b',
  group_label: 'Group',
  groups: [],                 // empty = members aren't asked for a group
  dept_label: 'Department',
  dept_mode: 'optional',      // required | optional | hidden
  idno_label: 'Membership number',
  idno_mode: 'optional',      // required | optional | hidden
  name_hint: '',
  help_contact: '',
  bank_name: '',
  account_name: '',
  account_number: '',
  order_prefix: 'ORD',
  positions: ['President', 'Vice President', 'Secretary', 'Financial Secretary', 'Treasurer', 'Public Relations Officer (PRO)'],
  modules: Object.fromEntries(Object.keys(MODULES).map((k) => [k, true])),
};

/** All settings, read once per request. */
export const getSettings = cache(async () => {
  const { rows } = await query('SELECT key, value FROM app_settings');
  const saved = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const s = { ...DEFAULTS, ...saved, modules: { ...DEFAULTS.modules, ...(saved.modules || {}) } };
  // Older installs kept bank details in .env — keep using them until they're entered in Settings
  s.bank_name ||= process.env.NEXT_PUBLIC_BANK_NAME || '';
  s.account_name ||= process.env.NEXT_PUBLIC_ACCOUNT_NAME || '';
  s.account_number ||= process.env.NEXT_PUBLIC_ACCOUNT_NUMBER || '';
  return s;
});

export async function saveSettings(values, userId) {
  for (const [key, value] of Object.entries(values)) {
    if (!(key in DEFAULTS)) continue;
    await query(
      `INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES ($1, $2, $3, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [key, JSON.stringify(value), userId]
    );
  }
}

/** Is a module switched on? */
export async function moduleOn(name) {
  return (await getSettings()).modules[name] !== false;
}
