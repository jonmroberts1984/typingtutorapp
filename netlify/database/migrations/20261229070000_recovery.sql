-- For logging in without emailed codes: a one-time recovery code, stored only as a hash, for choosing a new password
ALTER TABLE accounts ADD COLUMN recovery TEXT;
