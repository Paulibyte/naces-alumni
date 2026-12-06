-- Make the app reusable by any group: branding and options live in the database, edited in Admin → Settings.

CREATE TABLE app_settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  updated_by  INT REFERENCES users(id),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Member groups (e.g. "Set", "Chapter", "Branch") are now configurable labels, not fixed codes
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_alumni_set_check;
ALTER TABLE users ALTER COLUMN alumni_set DROP NOT NULL;

-- Existing NACES installation: keep its identity exactly as it was
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE alumni_set IN ('ND2005','HND2008','BOTH')) THEN
    UPDATE users SET alumni_set = CASE alumni_set
      WHEN 'ND2005' THEN 'ND 2005' WHEN 'HND2008' THEN 'HND 2008' WHEN 'BOTH' THEN 'ND 2005 & HND 2008' ELSE alumni_set END;
    INSERT INTO app_settings (key, value) VALUES
      ('org_name',     '"NACES Alumni"'),
      ('short_name',   '"NACES"'),
      ('tagline',      '"ND 2005 & HND 2008 Sets · Federal Polytechnic Nekede, Owerri"'),
      ('group_label',  '"Set"'),
      ('groups',       '["ND 2005", "HND 2008", "ND 2005 & HND 2008"]'),
      ('idno_label',   '"Matric / Reg. number"'),
      ('name_hint',    '"Surname first, as known in school"'),
      ('order_prefix', '"NACES"')
    ON CONFLICT (key) DO NOTHING;
  END IF;
END $$;
