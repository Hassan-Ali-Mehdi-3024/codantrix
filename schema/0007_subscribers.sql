-- Codantrix Labs — D1 schema, migration 0007
-- Field notes list (board task O3): double opt-in subscribers.
-- Apply: wrangler d1 execute codantrix-labs-db --remote --file=./schema/0007_subscribers.sql
-- Local: wrangler d1 execute codantrix-labs-db --local  --file=./schema/0007_subscribers.sql
-- Idempotent (IF NOT EXISTS everywhere).
--
-- status flow: pending → confirmed → unsubscribed (→ pending again on re-signup).
--   pending      signed up, not yet confirmed. Also where signups land when
--                RESEND_API_KEY is not set (confirm_sent_at stays NULL, so a
--                later bulk "send confirmation" pass can find them).
--   confirmed    clicked the confirmation link. Only these get field notes.
--   unsubscribed kept for audit + suppression; never emailed again unless
--                they sign up and confirm again.
--
-- Privacy: same pattern as the rest of the schema. The raw IP is only used
-- in the short-lived rate_limit table (pruned after ~5 minutes); here we
-- keep the 2-letter cf-ipcountry, never the IP.
--
-- Tokens: 64 hex chars (32 random bytes), from generateToken() in
-- worker/lib/auth.ts. The unsubscribe token never changes for a row, so every
-- email ever sent keeps a working unsubscribe link.
CREATE TABLE IF NOT EXISTS subscribers (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  email              TEXT    NOT NULL COLLATE NOCASE UNIQUE,   -- stored lowercased; unique ignoring case
  status             TEXT    NOT NULL DEFAULT 'pending',       -- 'pending' | 'confirmed' | 'unsubscribed'
  source             TEXT,                                     -- form's `source` (page slug), e.g. 'writing', 'post'
  confirm_token      TEXT    UNIQUE,
  unsubscribe_token  TEXT    NOT NULL UNIQUE,
  created_at         INTEGER NOT NULL,                         -- unix ms
  updated_at         INTEGER NOT NULL,                         -- unix ms
  confirmed_at       INTEGER,
  unsubscribed_at    INTEGER,
  confirm_sent_at    INTEGER,                                  -- last confirmation / notice email; throttles re-sends
  ip_country         TEXT                                      -- 2-letter cf-ipcountry
);

CREATE INDEX IF NOT EXISTS idx_subscribers_status_created ON subscribers(status, created_at DESC);
