-- v1.6: Executives page — who holds each position, their profile, and past executives.
-- Positions here are for display; app permissions are still set with member roles.
CREATE TABLE IF NOT EXISTS exco_appointments (
  id            SERIAL PRIMARY KEY,
  user_id       INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL CHECK (length(title) BETWEEN 2 AND 80),
  body          TEXT NOT NULL DEFAULT 'Executive Council' CHECK (length(body) BETWEEN 2 AND 80),
  sort_order    INT NOT NULL DEFAULT 100,
  term_start    DATE,
  term_end      DATE,                      -- planned end of tenure (shown); the term is over when ended_at is set
  message       TEXT CHECK (message IS NULL OR length(message) <= 1500),
  show_contact  BOOLEAN NOT NULL DEFAULT true, -- officers' phone/email shown to members on the Executives page
  election_id   INT REFERENCES elections(id) ON DELETE SET NULL,
  ended_at      TIMESTAMPTZ,
  created_by    INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exco_current ON exco_appointments(body, sort_order) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS exco_user ON exco_appointments(user_id);
