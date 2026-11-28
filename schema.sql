-- Rulează o singură dată în Cloudflare: Storage & Databases -> D1 -> artnode-db -> Console
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'noua',
  paid INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT NOT NULL,
  payment TEXT,
  note TEXT,
  total INTEGER NOT NULL,
  email_sent INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS order_items (
  order_id TEXT NOT NULL,
  idx INTEGER NOT NULL,
  summary TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  mono INTEGER NOT NULL DEFAULT 0,
  image TEXT NOT NULL,
  guide TEXT,
  PRIMARY KEY (order_id, idx)
);
CREATE TABLE IF NOT EXISTS login_attempts (
  ip TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS gallery (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  title TEXT,
  image TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_ip ON login_attempts (ip);
