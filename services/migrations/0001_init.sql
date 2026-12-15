-- Nyxih Services v1 schema (D1 / SQLite).
-- All timestamps are Unix seconds. No images, chat logs, PoE tokens or IP history.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  poe_account TEXT,
  poe_character TEXT,
  display_name TEXT NOT NULL,
  contact_discord TEXT,
  contact_ign TEXT,
  region TEXT,
  show_level INTEGER NOT NULL DEFAULT 1,
  banned_at INTEGER,
  banned_reason TEXT
);

CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  league TEXT NOT NULL,
  category TEXT NOT NULL,
  subtype TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  price_amount REAL NOT NULL DEFAULT 0,
  price_currency TEXT NOT NULL DEFAULT 'free',
  region TEXT,
  status TEXT NOT NULL DEFAULT 'open', -- open | paused | removed | expired
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  bumped_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  removed_at INTEGER
);
CREATE INDEX IF NOT EXISTS listings_feed
  ON listings(status, game, league, category, subtype, expires_at, bumped_at);
CREATE INDEX IF NOT EXISTS listings_user ON listings(user_id, status);

-- One row per user, overwritten; no history. Retained for last-seen display.
CREATE TABLE IF NOT EXISTS presence (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  game TEXT,
  league TEXT,
  character_name TEXT,
  class TEXT,
  level INTEGER,
  in_game INTEGER NOT NULL DEFAULT 0,
  afk INTEGER NOT NULL DEFAULT 0,
  afk_since INTEGER,
  accepting INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  buyer_user_id TEXT NOT NULL,
  seller_user_id TEXT NOT NULL,
  listing_id TEXT NOT NULL,
  buyer_character TEXT NOT NULL,
  seller_character TEXT NOT NULL,
  game TEXT NOT NULL,
  league TEXT NOT NULL,
  summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  -- pending | seen | accepted | invited | declined | cancelled | completed | expired
  created_at INTEGER NOT NULL,
  whispered_at INTEGER,
  seen_at INTEGER,
  accepted_at INTEGER,
  invited_at INTEGER,
  seller_done_at INTEGER,
  completed_at INTEGER,
  closed_at INTEGER,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS requests_buyer ON requests(buyer_user_id, created_at);
CREATE INDEX IF NOT EXISTS requests_seller ON requests(seller_user_id, status, created_at);
CREATE INDEX IF NOT EXISTS requests_listing ON requests(listing_id, status);

-- One review per completed request. Buyer -> seller only.
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests(id) ON DELETE CASCADE,
  buyer_user_id TEXT NOT NULL,
  seller_user_id TEXT NOT NULL,
  listing_id TEXT,
  value INTEGER NOT NULL CHECK (value IN (-1, 1)),
  body TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER,
  removed_at INTEGER,
  removed_by TEXT,
  remove_reason TEXT
);
CREATE INDEX IF NOT EXISTS reviews_seller ON reviews(seller_user_id, removed_at, created_at);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL, -- listing | user | review | request
  target_id TEXT NOT NULL,
  reporter_user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  resolved_by TEXT,
  action TEXT
);
CREATE INDEX IF NOT EXISTS reports_status ON reports(resolved_at, created_at);

CREATE TABLE IF NOT EXISTS mod_actions (
  id TEXT PRIMARY KEY,
  mod_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  action TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);

-- Token/IP write quotas for cheap abuse control. Not used for heartbeat.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
