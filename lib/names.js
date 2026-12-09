// Name and phone keys shared by login and member import (no database or Excel code here).
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const low = (s) => norm(s).toLowerCase();

/** Same rule as the database's naces_name_key(): lower case, letters/digits only, words sorted. */
export function nameKey(n) {
  return low(n).replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean).sort().join(' ');
}
export function phoneKey(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (!d) return '';
  return d.startsWith('234') && d.length === 13 ? '0' + d.slice(3) : d;
}
/** "ACHILONU NNAMDI" → "Achilonu Nnamdi"; leaves mixed-case names alone. */
export function titleCase(n) {
  n = norm(n);
  if (n !== n.toUpperCase()) return n;
  return n.toLowerCase().replace(/(^|[\s'’.-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
}
