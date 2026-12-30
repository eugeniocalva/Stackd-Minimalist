-- The PIN is gone (PRD 1.7.0 decision 154): a device signs in with the
-- email code alone. What was kept about it is deleted, not only unused.
ALTER TABLE users DROP COLUMN pin_salt;
ALTER TABLE users DROP COLUMN pin_hash;
ALTER TABLE users DROP COLUMN pin_version;
ALTER TABLE users DROP COLUMN pin_fails;
ALTER TABLE users DROP COLUMN pin_locked;
ALTER TABLE sessions DROP COLUMN pin_version;
