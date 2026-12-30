-- Ilm Safar API schema (Cloudflare D1 / SQLite). Safe to re-run.
CREATE TABLE IF NOT EXISTS stats (
  qid     TEXT PRIMARY KEY,
  seen    INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reports (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  qid      TEXT NOT NULL,
  reason   TEXT NOT NULL,
  note     TEXT,
  chosen   TEXT,
  version  INTEGER,
  created  TEXT NOT NULL,
  status   TEXT NOT NULL DEFAULT 'open'  -- open | fixed | dismissed
);
CREATE INDEX IF NOT EXISTS reports_status ON reports (status, qid);

-- Per-client daily counters for abuse limits. The key is a salted hash, never the raw IP.
CREATE TABLE IF NOT EXISTS rate (
  key   TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  day   TEXT NOT NULL
);
