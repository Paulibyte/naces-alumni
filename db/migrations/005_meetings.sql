-- NACES Alumni App — Stage 5: Board & general meetings (video via self-hosted LiveKit)

CREATE TABLE meetings (
  id            SERIAL PRIMARY KEY,
  title         TEXT NOT NULL,
  agenda        TEXT,
  audience      TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all','executives')),
  starts_at     TIMESTAMPTZ NOT NULL,
  duration_min  INT NOT NULL DEFAULT 60 CHECK (duration_min BETWEEN 15 AND 480),
  room_name     TEXT NOT NULL UNIQUE,      -- random, so rooms can't be guessed
  status        TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','cancelled','ended')),
  started_at    TIMESTAMPTZ,               -- first time anyone joined
  ended_at      TIMESTAMPTZ,
  created_by    INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX meetings_start ON meetings(starts_at DESC);

-- Who attended (useful for minutes and quorum)
CREATE TABLE meeting_attendance (
  meeting_id      INT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  user_id         INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  joins           INT NOT NULL DEFAULT 1,
  PRIMARY KEY (meeting_id, user_id)
);
