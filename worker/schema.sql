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

-- Leaderboards (opt-in). A player is a random id made on the device plus a nickname;
-- nothing ties it to a person. One row per board, period and player holds that player's best.
CREATE TABLE IF NOT EXISTS players (
  player  TEXT PRIMARY KEY,           -- 32 hex chars, random, made on the device
  name    TEXT NOT NULL,
  banned  INTEGER NOT NULL DEFAULT 0,
  created TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scores (
  board   TEXT NOT NULL,              -- exam:mode, e.g. css:blitz
  period  TEXT NOT NULL,              -- 'all' or the Monday that starts the week (Pakistan time)
  player  TEXT NOT NULL,
  score   INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  created TEXT NOT NULL,
  PRIMARY KEY (board, period, player)
);
CREATE INDEX IF NOT EXISTS scores_rank ON scores (board, period, score DESC, created);
