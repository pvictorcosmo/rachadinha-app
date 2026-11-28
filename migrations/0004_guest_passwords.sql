ALTER TABLE users ADD COLUMN guest_password_hash TEXT;
CREATE UNIQUE INDEX users_guest_password_by_group ON users(guest_group_id, guest_password_hash)
  WHERE guest_group_id IS NOT NULL AND guest_password_hash IS NOT NULL;
