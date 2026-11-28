ALTER TABLE expenses
  ADD COLUMN quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 100000);

ALTER TABLE expenses
  ADD COLUMN unit_price_cents INTEGER CHECK (unit_price_cents IS NULL OR unit_price_cents > 0);
