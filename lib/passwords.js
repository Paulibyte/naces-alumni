import crypto from 'crypto';

// Easy to read aloud or type from WhatsApp: no 0/O, 1/l/I look-alikes. e.g. "Kp7m-Qx4t-9Ha"
const ALPHA = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function generatePassword() {
  const pick = (n) => Array.from(crypto.randomBytes(n), (b) => ALPHA[b % ALPHA.length]).join('');
  return `${pick(4)}-${pick(4)}-${pick(3)}`;
}

/** Nigerian numbers to WhatsApp international format: 0803… → 234803… */
export function waNumber(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('234')) return d;
  if (d.startsWith('0') && d.length === 11) return '234' + d.slice(1);
  return d;
}
