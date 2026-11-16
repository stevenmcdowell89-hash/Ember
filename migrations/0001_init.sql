-- One row per calendar day: normalised Garmin daily, HRV, sleep and Body Battery fields (JSON)
CREATE TABLE IF NOT EXISTS day (date TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at INTEGER NOT NULL);
-- One row per activity
CREATE TABLE IF NOT EXISTS act (id TEXT PRIMARY KEY, start_local TEXT NOT NULL, json TEXT NOT NULL);
-- Intraday series per day: HR (2-min), Body Battery key points and events, derived strain curve
CREATE TABLE IF NOT EXISTS intraday (date TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at INTEGER NOT NULL);
-- Small key/value store: token cache, cursors, weight, fitness age, zones, sync log
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- Things the owner enters in the app (check-ins, RPE), shared across devices
CREATE TABLE IF NOT EXISTS input (kind TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (kind, key));
-- Reserved for push notifications later (Web Push subscription per device)
CREATE TABLE IF NOT EXISTS push_sub (endpoint TEXT PRIMARY KEY, json TEXT NOT NULL, created_at INTEGER NOT NULL);
