-- Boutique POS schema (PostgreSQL). Safe to re-run: uses IF NOT EXISTS.
CREATE TABLE IF NOT EXISTS users (
  id                serial PRIMARY KEY,
  name              text NOT NULL,
  role              text NOT NULL CHECK (role IN ('owner','staff')),
  pin_hash          text NOT NULL,                    -- bcrypt hash created by the server
  commission_rate   numeric(6,4) NOT NULL DEFAULT 0.05 CHECK (commission_rate >= 0 AND commission_rate <= 1),
  discount_cap_pct  numeric(5,2),                     -- NULL = use shop default
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key   text PRIMARY KEY,
  value text NOT NULL
);
INSERT INTO settings (key, value) VALUES ('default_staff_discount_pct', '10') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS products (
  id                  serial PRIMARY KEY,
  sku                 text NOT NULL UNIQUE,
  name                text NOT NULL,
  category            text NOT NULL,
  brand               text NOT NULL DEFAULT '',
  style_detail        text NOT NULL DEFAULT '',        -- sleeve / style: Long Sleeve, Cropped, Tailored...
  color               text NOT NULL DEFAULT '',
  size                text NOT NULL DEFAULT '',
  cost_price          numeric(12,2) NOT NULL CHECK (cost_price >= 0),
  selling_price       numeric(12,2) NOT NULL CHECK (selling_price >= 0),
  stock_qty           integer NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_stock_threshold integer NOT NULL DEFAULT 3 CHECK (low_stock_threshold >= 0),
  is_active           boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_products_active ON products (is_active);
CREATE INDEX IF NOT EXISTS idx_products_category ON products (category);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products (brand);

CREATE SEQUENCE IF NOT EXISTS receipt_seq;

CREATE TABLE IF NOT EXISTS sales (
  id                 serial PRIMARY KEY,
  receipt_no         text NOT NULL UNIQUE,
  user_id            integer NOT NULL REFERENCES users(id),
  payment_method     text NOT NULL CHECK (payment_method IN ('cash','mobile_money','card','bank_transfer')),
  gross_total        numeric(12,2) NOT NULL,
  discount_total     numeric(12,2) NOT NULL DEFAULT 0,
  net_total          numeric(12,2) NOT NULL,
  cogs_total         numeric(12,2) NOT NULL,
  profit_total       numeric(12,2) NOT NULL,
  commission_total   numeric(12,2) NOT NULL DEFAULT 0,
  commission_status  text NOT NULL DEFAULT 'unpaid' CHECK (commission_status IN ('unpaid','paid')),
  commission_paid_at timestamptz,
  override_by        integer REFERENCES users(id),
  customer_note      text NOT NULL DEFAULT '',
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sales_created ON sales (created_at);
CREATE INDEX IF NOT EXISTS idx_sales_user ON sales (user_id, created_at);

CREATE TABLE IF NOT EXISTS sale_items (
  id               serial PRIMARY KEY,
  sale_id          integer NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id       integer NOT NULL REFERENCES products(id),
  sku              text NOT NULL,
  name             text NOT NULL,
  detail           text NOT NULL DEFAULT '',            -- "Zara · Long Sleeve · M · Red" snapshot
  qty              integer NOT NULL CHECK (qty > 0),
  unit_price       numeric(12,2) NOT NULL,
  unit_cost        numeric(12,2) NOT NULL,
  discount_amount  numeric(12,2) NOT NULL DEFAULT 0,
  gross_line_total numeric(12,2) NOT NULL,
  net_line_total   numeric(12,2) NOT NULL,
  line_profit      numeric(12,2) NOT NULL,
  line_commission  numeric(12,2) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items (sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON sale_items (product_id);

CREATE TABLE IF NOT EXISTS stock_movements (
  id          serial PRIMARY KEY,
  product_id  integer NOT NULL REFERENCES products(id),
  kind        text NOT NULL CHECK (kind IN ('initial','restock','adjustment','sale')),
  qty_change  integer NOT NULL,
  qty_after   integer NOT NULL,
  note        text NOT NULL DEFAULT '',
  user_id     integer REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_movements_product ON stock_movements (product_id, created_at);

CREATE TABLE IF NOT EXISTS expenses (
  id           serial PRIMARY KEY,
  expense_date date NOT NULL,
  category     text NOT NULL,
  description  text NOT NULL DEFAULT '',
  amount       numeric(12,2) NOT NULL CHECK (amount > 0),
  created_by   integer REFERENCES users(id),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (expense_date);

-- Failed PIN attempts (login + owner override) for throttling
CREATE TABLE IF NOT EXISTS pin_failures (
  id         serial PRIMARY KEY,
  user_id    integer NOT NULL,
  kind       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pin_failures ON pin_failures (user_id, kind, created_at);

-- Voided sales and commission payment links
ALTER TABLE sales ADD COLUMN IF NOT EXISTS voided_at timestamptz;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS voided_by integer REFERENCES users(id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS void_reason text;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS commission_expense_id integer REFERENCES expenses(id) ON DELETE SET NULL;
ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_kind_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_kind_check CHECK (kind IN ('initial','restock','adjustment','sale','void'));
