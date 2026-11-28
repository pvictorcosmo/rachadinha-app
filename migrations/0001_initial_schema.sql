-- Rachadinha: initial schema (Cloudflare D1 / SQLite). Money in integer cents, dates as ISO text (UTC).

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,              -- lower case
  password_hash TEXT,                      -- pbkdf2$<iterations>$<salt>$<hash>; NULL for Google-only accounts
  google_sub TEXT UNIQUE,                  -- Google account id, when linked
  phone TEXT UNIQUE,                       -- digits with 55; only used by the WhatsApp bot (optional)
  pix_key TEXT,
  pix_key_type TEXT CHECK (pix_key_type IN ('cpf','cnpj','phone','email','random')),
  created_at TEXT NOT NULL
);

-- Failed logins per e-mail, to slow down password guessing.
CREATE TABLE login_attempts (
  key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  window_start TEXT NOT NULL
);

CREATE TABLE expense_groups (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  invite_token TEXT NOT NULL UNIQUE,
  simplify_debts INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

-- A person inside a group. user_id is NULL until someone claims the name through the invite link.
CREATE TABLE members (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES expense_groups(id),
  user_id INTEGER REFERENCES users(id),
  name TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  UNIQUE (group_id, user_id)
);
CREATE INDEX members_by_user ON members(user_id);

CREATE TABLE expenses (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES expense_groups(id),
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  category TEXT NOT NULL DEFAULT 'geral',
  spent_on TEXT NOT NULL,                  -- YYYY-MM-DD
  split_mode TEXT NOT NULL CHECK (split_mode IN ('equal','exact','percent','shares')),
  everyone INTEGER NOT NULL DEFAULT 0,     -- 1 = "todo o grupo": every member, including people who join later
  source TEXT NOT NULL DEFAULT 'app' CHECK (source IN ('app','whatsapp')),
  created_by_member INTEGER NOT NULL REFERENCES members(id),
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX expenses_by_group ON expenses(group_id, deleted_at, spent_on);

CREATE TABLE expense_payers (
  expense_id INTEGER NOT NULL REFERENCES expenses(id),
  member_id INTEGER NOT NULL REFERENCES members(id),
  cents INTEGER NOT NULL CHECK (cents > 0),
  PRIMARY KEY (expense_id, member_id)
);

-- Empty when everyone = 1. value meaning depends on split_mode (see packages/shared/src/split.ts).
CREATE TABLE expense_participants (
  expense_id INTEGER NOT NULL REFERENCES expenses(id),
  member_id INTEGER NOT NULL REFERENCES members(id),
  value INTEGER NOT NULL,
  PRIMARY KEY (expense_id, member_id)
);

CREATE TABLE settlements (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES expense_groups(id),
  from_member INTEGER NOT NULL REFERENCES members(id),
  to_member INTEGER NOT NULL REFERENCES members(id),
  cents INTEGER NOT NULL CHECK (cents > 0),
  method TEXT NOT NULL CHECK (method IN ('pix','cash')),
  created_by_member INTEGER NOT NULL REFERENCES members(id),
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX settlements_by_group ON settlements(group_id, deleted_at);

CREATE TABLE comments (
  id INTEGER PRIMARY KEY,
  expense_id INTEGER NOT NULL REFERENCES expenses(id),
  member_id INTEGER NOT NULL REFERENCES members(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE activity (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES expense_groups(id),
  member_id INTEGER REFERENCES members(id),
  kind TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',         -- JSON
  created_at TEXT NOT NULL
);
CREATE INDEX activity_by_group ON activity(group_id, created_at);

-- WhatsApp bot: message ids already handled (Meta retries webhooks) …
CREATE TABLE bot_processed_messages (
  message_id TEXT PRIMARY KEY,
  received_at TEXT NOT NULL
);

-- … and commands waiting for "em qual grupo?".
CREATE TABLE bot_pending_commands (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  command TEXT NOT NULL,                   -- JSON of the parsed BotCommand
  created_at TEXT NOT NULL,
  used_at TEXT
);
