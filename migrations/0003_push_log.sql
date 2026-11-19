-- v10.0 (v3 round 1): one row per push attempt per phone. Sent / failed / skipped, then the phone stamps shown and tapped.
-- Also created on demand by src/push.js (ensureTables), so the Worker works whether or not this was applied.
CREATE TABLE IF NOT EXISTS push_log (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, key TEXT NOT NULL, sub TEXT, status TEXT NOT NULL, code INTEGER, detail TEXT, due_at INTEGER, sent_at INTEGER NOT NULL, shown_at INTEGER, clicked_at INTEGER, nonce TEXT);
