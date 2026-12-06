// Rescue tool on the server, e.g. if the only administrator is locked out:
//   npm run reset-password -- someone@example.com
// Prints a new temporary password; the person must choose their own at next login.
require('dotenv').config();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Client } = require('pg');

(async () => {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email) { console.error('Usage: npm run reset-password -- email@example.com'); process.exit(1); }
  const A = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n) => Array.from(crypto.randomBytes(n), (b) => A[b % A.length]).join('');
  const password = `${pick(4)}-${pick(4)}-${pick(3)}`;
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const { rows } = await c.query(
    `UPDATE users SET password_hash=$1, must_change_password=true WHERE lower(email)=$2 RETURNING id, full_name, role, status`,
    [await bcrypt.hash(password, 10), email]
  );
  if (!rows[0]) { console.error(`No account with email ${email}`); process.exit(1); }
  await c.query('DELETE FROM sessions WHERE user_id=$1', [rows[0].id]);
  await c.query(`INSERT INTO audit_log (actor_id, action, details) VALUES (NULL, 'member.password_reset_cli', $1)`, [JSON.stringify({ member_id: rows[0].id })]);
  console.log(`New temporary password for ${rows[0].full_name} (${rows[0].role}, ${rows[0].status}): ${password}`);
  await c.end();
})();
