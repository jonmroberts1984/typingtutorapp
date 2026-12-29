-- Parent accounts. Children never have one: their players sit inside a parent's account under made-up names.
CREATE TABLE accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  pass TEXT NOT NULL,
  adult_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- A code waiting to be typed. ticket and code are stored only as hashes; pass is the new password's hash for sign-up
CREATE TABLE codes (
  ticket TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('signup', 'login', 'reset')),
  email TEXT NOT NULL,
  pass TEXT,
  tries INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE sessions (
  token TEXT PRIMARY KEY,
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX sessions_account ON sessions (account_id);
CREATE TABLE players (
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  data TEXT,
  v INT NOT NULL DEFAULT 1,
  PRIMARY KEY (account_id, id)
);
-- Counts for slowing down guessing and spam. k is a hash, never an address
CREATE TABLE limits (
  k TEXT PRIMARY KEY,
  n INT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
