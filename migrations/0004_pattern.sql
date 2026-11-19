-- v11.0 (v3 round 2): pattern-engine findings, one row per finding id, first and last seen. The phone runs the checks
-- (public/patterns.js) and posts them; also created on demand by src/worker.js. Journal entries and illness/travel periods
-- live in the existing `input` table (kinds "journal" and "mode"), so no other table is needed.
CREATE TABLE IF NOT EXISTS pattern (id TEXT PRIMARY KEY, json TEXT NOT NULL, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL);
