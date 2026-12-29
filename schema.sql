-- Run only on your NEW millie-finance-db. Safe to re-run, no existing records removed.
CREATE TABLE IF NOT EXISTS millie_state (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  revision INTEGER NOT NULL CHECK(revision >= 0),
  request_id TEXT NOT NULL DEFAULT '',
  digest TEXT NOT NULL DEFAULT '',
  chunk_count INTEGER NOT NULL DEFAULT 0 CHECK(chunk_count BETWEEN 0 AND 32),
  updated_at TEXT
);
INSERT OR IGNORE INTO millie_state(id, revision) VALUES (1, 0);
CREATE TABLE IF NOT EXISTS millie_chunks (
  revision INTEGER NOT NULL,
  chunk_index INTEGER NOT NULL CHECK(chunk_index >= 0),
  chunk TEXT NOT NULL,
  PRIMARY KEY(revision, chunk_index)
);
CREATE TABLE IF NOT EXISTS millie_daily_briefs (
  brief_day TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  summary_json TEXT NOT NULL,
  generated_at TEXT NOT NULL
);
