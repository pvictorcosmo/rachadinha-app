-- Lista de compras do grupo: qualquer pessoa coloca o que lembrar; quem comprar marca.
CREATE TABLE shopping_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES expense_groups(id),
  name TEXT NOT NULL,
  added_by_member INTEGER NOT NULL REFERENCES members(id),
  created_at TEXT NOT NULL,
  bought_by_member INTEGER REFERENCES members(id),
  bought_at TEXT
);

CREATE INDEX shopping_items_group ON shopping_items (group_id, bought_at);
