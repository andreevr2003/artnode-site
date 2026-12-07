-- Lista de așteptare (pagina /asteptare). Rulează o singură dată în Cloudflare: D1 -> artnode-db -> Console.
CREATE TABLE IF NOT EXISTS waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  src TEXT,
  token TEXT NOT NULL,
  unsubscribed INTEGER NOT NULL DEFAULT 0,
  last_campaign INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_waitlist_token ON waitlist (token);
CREATE TABLE IF NOT EXISTS waitlist_campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0
);
