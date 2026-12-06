-- NACES Alumni App — Stage 6: Shop

CREATE TABLE products (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  description   TEXT,
  category      TEXT,
  price         NUMERIC(12,2) NOT NULL CHECK (price > 0),
  stock         INT CHECK (stock IS NULL OR stock >= 0),   -- NULL = no limit (e.g. made to order)
  options       TEXT,          -- comma-separated choices, e.g. "S, M, L, XL"; blank = none
  option_label  TEXT,          -- e.g. "Size"
  active        BOOLEAN NOT NULL DEFAULT true,
  created_by    INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE product_images (
  id          SERIAL PRIMARY KEY,
  product_id  INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  path        TEXT NOT NULL,
  thumb_path  TEXT NOT NULL,
  sort_order  INT NOT NULL DEFAULT 0
);
CREATE INDEX product_images_p ON product_images(product_id, sort_order, id);

CREATE TABLE cart_items (
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id  INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  option      TEXT NOT NULL DEFAULT '',
  qty         INT NOT NULL CHECK (qty BETWEEN 1 AND 99),
  added_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id, option)
);

CREATE TABLE orders (
  id              SERIAL PRIMARY KEY,
  user_id         INT NOT NULL REFERENCES users(id),
  status          TEXT NOT NULL DEFAULT 'awaiting_payment'
                  CHECK (status IN ('awaiting_payment','payment_review','paid','ready','completed','cancelled')),
  total           NUMERIC(12,2) NOT NULL CHECK (total > 0),
  delivery        TEXT NOT NULL CHECK (delivery IN ('pickup','delivery')),
  address         TEXT,
  phone           TEXT,
  member_note     TEXT,
  -- payment slip (bank transfer)
  slip_path       TEXT,
  paid_on         DATE,
  reference       TEXT,
  slip_uploaded_at TIMESTAMPTZ,
  manager_note    TEXT,          -- e.g. why a slip was rejected, pickup instructions
  confirmed_by    INT REFERENCES users(id),
  confirmed_at    TIMESTAMPTZ,
  cancelled_reason TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX orders_user ON orders(user_id, created_at DESC);
CREATE INDEX orders_status ON orders(status);

-- Items are copied at the moment of ordering, so later price/name changes don't alter past orders
CREATE TABLE order_items (
  id          SERIAL PRIMARY KEY,
  order_id    INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id  INT REFERENCES products(id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  option      TEXT NOT NULL DEFAULT '',
  unit_price  NUMERIC(12,2) NOT NULL,
  qty         INT NOT NULL CHECK (qty > 0)
);
CREATE INDEX order_items_o ON order_items(order_id);
