-- NACES Alumni App — Stage 7: Association account (transparency), withdrawals, savings scheme

-- New roles: Treasurer (keeps the account) and President (authorises withdrawals)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('member','fin_sec','treasurer','president','publicity','electoral','secretary','admin'));

-- Money in/out of the association account that the app doesn't already know about:
--   opening = balance in the bank when the app started being used
--   income  = other money received (bank interest, grants, sponsorship...)
--   expense = a withdrawal: requested → authorised (or rejected) → paid
CREATE TABLE treasury_entries (
  id             SERIAL PRIMARY KEY,
  kind           TEXT NOT NULL CHECK (kind IN ('opening','income','expense')),
  amount         NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  purpose        TEXT NOT NULL,
  payee          TEXT,
  entry_date     DATE NOT NULL,
  status         TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('pending','approved','rejected','cancelled','paid')),
  requested_by   INT REFERENCES users(id),
  authorised_by  INT REFERENCES users(id),
  authorised_at  TIMESTAMPTZ,
  auth_note      TEXT,
  paid_by        INT REFERENCES users(id),
  paid_at        DATE,
  reference      TEXT,
  receipt_path   TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX treasury_entries_kind ON treasury_entries(kind, status);
-- Only one opening balance
CREATE UNIQUE INDEX treasury_one_opening ON treasury_entries(kind) WHERE kind = 'opening';

-- Regular check of the app's figure against the real bank statement
CREATE TABLE bank_checks (
  id              SERIAL PRIMARY KEY,
  as_of           DATE NOT NULL,
  bank_balance    NUMERIC(14,2) NOT NULL,
  app_balance     NUMERIC(14,2) NOT NULL,   -- what the app showed at the time
  note            TEXT,
  statement_path  TEXT,                     -- statement copy, executives only
  recorded_by     INT REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Savings scheme: fixed cycles, everyone is paid out together at the end
CREATE TABLE savings_cycles (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  description   TEXT,
  start_month   TEXT NOT NULL CHECK (start_month ~ '^\d{4}-\d{2}$'),
  end_month     TEXT NOT NULL CHECK (end_month ~ '^\d{4}-\d{2}$'),
  payout_date   DATE NOT NULL,
  amount_mode   TEXT NOT NULL CHECK (amount_mode IN ('fixed','choose')),
  fixed_amount  NUMERIC(12,2),
  min_amount    NUMERIC(12,2),
  late_join     TEXT NOT NULL DEFAULT 'catch_up' CHECK (late_join IN ('catch_up','from_join','closed')),
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid_out')),
  created_by    INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_month >= start_month)
);

CREATE TABLE savings_members (
  cycle_id        INT NOT NULL REFERENCES savings_cycles(id) ON DELETE CASCADE,
  user_id         INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  monthly_amount  NUMERIC(12,2) NOT NULL CHECK (monthly_amount > 0),
  start_month     TEXT NOT NULL,             -- first month this member owes
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (cycle_id, user_id)
);

CREATE TABLE savings_deposits (
  id           SERIAL PRIMARY KEY,
  cycle_id     INT NOT NULL REFERENCES savings_cycles(id) ON DELETE CASCADE,
  user_id      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  paid_on      DATE NOT NULL,
  method       TEXT NOT NULL DEFAULT 'bank_transfer',
  reference    TEXT,
  slip_path    TEXT,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','rejected')),
  review_note  TEXT,
  reviewed_by  INT REFERENCES users(id),
  reviewed_at  TIMESTAMPTZ,
  recorded_by  INT REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX savings_deposits_c ON savings_deposits(cycle_id, user_id);
CREATE INDEX savings_deposits_s ON savings_deposits(status);

CREATE TABLE savings_payouts (
  cycle_id   INT NOT NULL REFERENCES savings_cycles(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id),
  amount     NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  paid_at    DATE NOT NULL,
  reference  TEXT,
  paid_by    INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (cycle_id, user_id)
);
