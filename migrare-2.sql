-- Pentru baza D1 EXISTENTĂ (creată cu schema.sql veche). Rulează o singură dată în D1 -> Console.
ALTER TABLE orders ADD COLUMN email TEXT;
CREATE TABLE IF NOT EXISTS gallery (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  title TEXT,
  image TEXT NOT NULL
);
