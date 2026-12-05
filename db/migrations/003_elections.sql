-- NACES Alumni App — Stage 3: Elections

-- New role: Electoral Committee member (runs elections)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('member','fin_sec','publicity','electoral','admin'));

CREATE TABLE elections (
  id              SERIAL PRIMARY KEY,
  title           TEXT NOT NULL,
  description     TEXT,
  starts_at       TIMESTAMPTZ NOT NULL,
  ends_at         TIMESTAMPTZ NOT NULL CHECK (ends_at > starts_at),
  -- who may vote: all verified members / no outstanding balance / owing at most max_owing
  eligibility     TEXT NOT NULL DEFAULT 'all' CHECK (eligibility IN ('all','up_to_date','max_owing')),
  max_owing       NUMERIC(12,2),
  live_results    BOOLEAN NOT NULL DEFAULT false,   -- show running tallies to members while voting is open
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','declared')),
  closed_at       TIMESTAMPTZ,                      -- set when the committee closes voting early
  declared_at     TIMESTAMPTZ,
  created_by      INT REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE election_positions (
  id           SERIAL PRIMARY KEY,
  election_id  INT NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  sort_order   INT NOT NULL DEFAULT 0
);
CREATE INDEX election_positions_e ON election_positions(election_id, sort_order);

CREATE TABLE candidates (
  id            SERIAL PRIMARY KEY,
  position_id   INT NOT NULL REFERENCES election_positions(id) ON DELETE CASCADE,
  user_id       INT NOT NULL REFERENCES users(id),
  manifesto     TEXT,
  photo_path    TEXT,
  disqualified  BOOLEAN NOT NULL DEFAULT false,
  disq_reason   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (position_id, user_id)
);

-- Records THAT a member voted (one ballot per election) ...
CREATE TABLE ballots (
  election_id  INT NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  user_id      INT NOT NULL REFERENCES users(id),
  cast_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (election_id, user_id)
);

-- ... but votes are stored WITHOUT the voter, so nobody can see who voted for whom (secret ballot).
-- candidate_id NULL = abstained for that position.
CREATE TABLE votes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),   -- random ids: no running order to match against ballots
  election_id   INT NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  position_id   INT NOT NULL REFERENCES election_positions(id) ON DELETE CASCADE,
  candidate_id  INT REFERENCES candidates(id) ON DELETE CASCADE
);
CREATE INDEX votes_tally ON votes(position_id, candidate_id);
