-- Admin-created accounts and generated passwords
ALTER TABLE users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT false;  -- set when the admin generates a password
ALTER TABLE users ADD COLUMN created_by INT REFERENCES users(id);                   -- admin who added the member (NULL = self-registered)
ALTER TABLE users ADD COLUMN password_changed_at TIMESTAMPTZ;
