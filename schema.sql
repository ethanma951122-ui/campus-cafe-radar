-- Campus Cafe Radar seat reports (Cloudflare D1)
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cafe_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('green', 'yellow', 'red')),
  reporter_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  tags TEXT
);
CREATE INDEX IF NOT EXISTS idx_reports_cafe_time ON reports (cafe_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_time ON reports (created_at);
