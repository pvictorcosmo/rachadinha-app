-- Photo or emoji for each person and each group.
-- Photos are small squares resized in the browser (≤ 300 KB), stored as base64 so D1 and SQLite read them the same way.
CREATE TABLE photos (
  token TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/webp', 'image/jpeg')),
  data TEXT NOT NULL,
  created_at TEXT NOT NULL
);

ALTER TABLE users ADD COLUMN avatar_photo TEXT;
ALTER TABLE users ADD COLUMN avatar_emoji TEXT;

ALTER TABLE expense_groups ADD COLUMN photo TEXT;
ALTER TABLE expense_groups ADD COLUMN emoji TEXT;
