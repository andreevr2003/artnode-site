-- Coduri personale de reducere (lista de așteptare). Rulează o singură dată în Cloudflare: D1 -> artnode-db -> Console.
ALTER TABLE waitlist ADD COLUMN code TEXT;
ALTER TABLE waitlist ADD COLUMN code_order TEXT;
ALTER TABLE waitlist ADD COLUMN code_mailed_at TEXT;
UPDATE waitlist SET code = 'AN-' || upper(hex(randomblob(3))) WHERE code IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_waitlist_code ON waitlist (code);
ALTER TABLE orders ADD COLUMN discount_code TEXT;
ALTER TABLE orders ADD COLUMN discount INTEGER NOT NULL DEFAULT 0;
