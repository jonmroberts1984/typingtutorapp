-- Players choose a username, typed or suggested, and can sign up with an email for getting back in. One email can have a few accounts, for brothers and sisters.
-- key is the username in small letters with only letters and digits, so 'Star Fox_7' and 'starfox7' can't both be taken
ALTER TABLE accounts ADD COLUMN key TEXT UNIQUE;
UPDATE accounts SET key = regexp_replace(lower(name), '[^a-z0-9]', '', 'g') WHERE name IS NOT NULL;
ALTER TABLE accounts DROP CONSTRAINT accounts_who;
ALTER TABLE accounts DROP CONSTRAINT accounts_email_key;
CREATE INDEX accounts_email ON accounts (email);
-- when a code sent to the address came back. NULL means it was taken as typed, so it may be wrong or someone else's: check it before trusting it with a password reset
ALTER TABLE accounts ADD COLUMN email_checked_at TIMESTAMPTZ;
-- a waiting code also remembers the chosen username (sign-up) or the account (adding an email)
ALTER TABLE codes ADD COLUMN name TEXT;
ALTER TABLE codes ADD COLUMN account_id UUID REFERENCES accounts(id) ON DELETE CASCADE;
ALTER TABLE codes DROP CONSTRAINT codes_purpose_check;
ALTER TABLE codes ADD CONSTRAINT codes_purpose_check CHECK (purpose IN ('signup', 'login', 'reset', 'email'));
