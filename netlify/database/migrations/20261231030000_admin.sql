-- The admin area. The owner is the account named in ADMIN_USERNAME, whatever its role says here
ALTER TABLE accounts ADD COLUMN role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'helper', 'admin'));
-- a paused account can't log in. Its progress is kept
ALTER TABLE accounts ADD COLUMN paused_at TIMESTAMPTZ;
CREATE INDEX accounts_made ON accounts (created_at);
-- after typing their password again, staff can make changes for a few minutes on that device
ALTER TABLE sessions ADD COLUMN unlocked_until TIMESTAMPTZ;
-- who did what. No usernames or emails here, only links to accounts, so a deleted account leaves nothing behind
CREATE TABLE admin_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  by_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  about_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  detail TEXT
);
CREATE INDEX admin_log_at ON admin_log (at);
CREATE INDEX admin_log_about ON admin_log (about_id);
-- switches for the whole site: 'signups' ('off' closes sign-up) and 'notice' (a line shown on the front page)
CREATE TABLE settings (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);
