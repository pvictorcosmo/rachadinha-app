-- Values the app creates for itself, such as the session signing key when SESSION_SECRET is not set.
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
