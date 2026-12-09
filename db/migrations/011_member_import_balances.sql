-- v1.4: members imported with their opening balances, with or without email;
-- login by name, email or phone; profile completion after first login.

-- Email is now optional (members on the association's list may not have one yet).
-- The unique index on lower(email) still stops duplicates; several members can have none.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;

-- Name key used to recognise a member who logs in with their name, whatever the word order or case:
-- "ACHILONU NNAMDI", "Nnamdi Achilonu" and "nnamdi  achilonu." all become "achilonu nnamdi".
CREATE OR REPLACE FUNCTION naces_name_key(n TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(string_agg(w, ' ' ORDER BY w COLLATE "C"), '')
    FROM unnest(regexp_split_to_array(trim(regexp_replace(lower(COALESCE(n, '')), '[^a-z0-9]+', ' ', 'g')), '\s+')) AS w
   WHERE w <> ''
$$;
ALTER TABLE users ADD COLUMN IF NOT EXISTS name_key TEXT;
UPDATE users SET name_key = naces_name_key(full_name);
CREATE OR REPLACE FUNCTION users_set_name_key() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.name_key := naces_name_key(NEW.full_name);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS users_name_key ON users;
CREATE TRIGGER users_name_key BEFORE INSERT OR UPDATE OF full_name ON users
  FOR EACH ROW EXECUTE FUNCTION users_set_name_key();
CREATE INDEX IF NOT EXISTS users_name_key_idx ON users(name_key);

-- Digits-only phone for login by phone (0803…, +234 803…, 234803… all match)
CREATE OR REPLACE FUNCTION naces_phone_key(p TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN d = '' THEN NULL
    WHEN d LIKE '234%' AND length(d) = 13 THEN '0' || substr(d, 4)
    ELSE d END
  FROM (SELECT regexp_replace(COALESCE(p, ''), '\D', '', 'g') AS d) x
$$;
CREATE INDEX IF NOT EXISTS users_phone_key_idx ON users(naces_phone_key(phone));

-- Profile completion. Members who registered themselves already gave their details.
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_completed_at TIMESTAMPTZ;
UPDATE users SET profile_completed_at = COALESCE(approved_at, created_at)
 WHERE profile_completed_at IS NULL AND (created_by IS NULL OR (phone IS NOT NULL AND email IS NOT NULL));

-- Where an imported member came from (shown to the Fin Sec), and the import batch for undo/audit
CREATE TABLE IF NOT EXISTS member_imports (
  id            SERIAL PRIMARY KEY,
  file_name     TEXT,
  balances_as_of DATE,
  created_count INT NOT NULL DEFAULT 0,
  balance_count INT NOT NULL DEFAULT 0,
  total_owed    NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_credit  NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_by    INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS import_id INT REFERENCES member_imports(id);
ALTER TABLE charges ADD COLUMN IF NOT EXISTS import_id INT REFERENCES member_imports(id);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS import_id INT REFERENCES member_imports(id);

-- Opening credit (money a member had paid ahead before the portal) is not new income,
-- so it gets its own method and is left out of treasury totals.
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_method_check;
ALTER TABLE payments ADD CONSTRAINT payments_method_check
  CHECK (method IN ('bank_transfer','cash','pos','other','opening_balance'));

-- The payment type that opening debts are filed under (the Fin Sec can rename it)
INSERT INTO payment_types (name, category, billing, description, active)
SELECT 'Arrears brought forward', 'other', 'one_off', 'Debts carried over from the association''s records before the portal', true
 WHERE NOT EXISTS (SELECT 1 FROM payment_types WHERE name = 'Arrears brought forward');

-- Failed logins, to slow down password guessing (kept 1 day)
CREATE TABLE IF NOT EXISTS login_failures (
  id          BIGSERIAL PRIMARY KEY,
  ident       TEXT NOT NULL,
  ip          TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_failures_ident ON login_failures(ident, created_at);
CREATE INDEX IF NOT EXISTS login_failures_ip ON login_failures(ip, created_at);
