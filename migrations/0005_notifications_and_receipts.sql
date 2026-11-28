CREATE TABLE push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  subscription_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX push_subscriptions_by_user ON push_subscriptions(user_id);

CREATE TABLE receipts (
  id TEXT PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES expense_groups(id),
  member_id INTEGER NOT NULL REFERENCES members(id),
  object_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX receipts_by_group ON receipts(group_id);

CREATE TABLE receipt_expenses (
  receipt_id TEXT NOT NULL REFERENCES receipts(id),
  expense_id INTEGER NOT NULL REFERENCES expenses(id),
  PRIMARY KEY (receipt_id, expense_id)
);
CREATE INDEX receipt_expenses_by_expense ON receipt_expenses(expense_id);
