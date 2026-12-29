-- Players can have their own account: a made-up username from our lists, and no email
ALTER TABLE accounts ADD COLUMN name TEXT UNIQUE;
ALTER TABLE accounts ALTER COLUMN email DROP NOT NULL;
ALTER TABLE accounts ALTER COLUMN adult_at DROP NOT NULL;
ALTER TABLE accounts ADD CONSTRAINT accounts_who CHECK ((email IS NULL) <> (name IS NULL));
