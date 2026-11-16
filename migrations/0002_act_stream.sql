-- Per-activity streams from the Garmin activity details endpoint: downsampled HR / speed / elevation over time, GPS polyline
CREATE TABLE IF NOT EXISTS act_stream (id TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at INTEGER NOT NULL);
