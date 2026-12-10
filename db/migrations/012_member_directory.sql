-- v1.5: member directory — profile photo, biography, a few personal photos, member spotlight.

ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_path    TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_thumb   TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio           TEXT CHECK (bio IS NULL OR length(bio) <= 3000);
ALTER TABLE users ADD COLUMN IF NOT EXISTS occupation    TEXT CHECK (occupation IS NULL OR length(occupation) <= 120);
ALTER TABLE users ADD COLUMN IF NOT EXISTS location      TEXT CHECK (location IS NULL OR length(location) <= 120);
-- Privacy: members appear in the directory by default; phone and email are hidden unless they choose to show them
ALTER TABLE users ADD COLUMN IF NOT EXISTS in_directory  BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS show_phone    BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS show_email    BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio_updated_at TIMESTAMPTZ;

-- A member's own photos (shown on their profile), at most 6 each — enforced in the app
CREATE TABLE IF NOT EXISTS member_photos (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  path        TEXT NOT NULL,
  thumb       TEXT NOT NULL,
  caption     TEXT CHECK (caption IS NULL OR length(caption) <= 200),
  width       INT,
  height      INT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS member_photos_user ON member_photos(user_id, created_at);

-- Member spotlight chosen by the PRO/Admin (shown on the dashboard and directory)
CREATE TABLE IF NOT EXISTS member_spotlights (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note        TEXT CHECK (note IS NULL OR length(note) <= 300),
  starts_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_on     DATE,
  created_by  INT REFERENCES users(id),
  ended_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS member_spotlights_live ON member_spotlights(starts_at DESC) WHERE ended_at IS NULL;
