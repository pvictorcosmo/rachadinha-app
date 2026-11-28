ALTER TABLE users ADD COLUMN guest_group_id INTEGER REFERENCES expense_groups(id);
