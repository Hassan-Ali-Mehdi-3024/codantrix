-- Codantrix Labs — D1 schema, migration 0006
-- Turns `leads` into a small CRM so no lead goes unanswered (board tasks O1 + O7).
-- Apply: wrangler d1 execute codantrix-labs-db --remote --file=./schema/0006_leads_crm.sql
-- Local: wrangler d1 execute codantrix-labs-db --local  --file=./schema/0006_leads_crm.sql
--
-- RUN ONCE. SQLite has no `ADD COLUMN IF NOT EXISTS`, so a second run fails
-- with "duplicate column name" (harmless, nothing is changed). Before applying
-- to a database, confirm the columns are absent:
--   wrangler d1 execute codantrix-labs-db --remote --command="PRAGMA table_info(leads)"
--
-- Columns already on `leads` (0001): id, conversation_id, email, name, context, created_at.
--
-- status         'new' | 'contacted' | 'qualified' | 'won' | 'lost' | 'not-a-fit'
--                Validated in worker/lib/leads.ts (no CHECK, so adding a value
--                later does not need a table rebuild).
-- follow_up_at   unix ms (UTC midnight of the chosen day); NULL = none set.
-- source         where the lead came from: 'chat' (capture_lead tool) or the
--                `source` sent to /api/lead (default 'form'). NULL on rows
--                captured before this migration.
-- heard_from     free text, "how did you hear about us" (optional form field).
-- last_touch_at  unix ms of the last time we contacted the lead.
-- notes          free text, admin-only.

ALTER TABLE leads ADD COLUMN status        TEXT NOT NULL DEFAULT 'new';
ALTER TABLE leads ADD COLUMN follow_up_at  INTEGER;
ALTER TABLE leads ADD COLUMN source        TEXT;
ALTER TABLE leads ADD COLUMN heard_from    TEXT;
ALTER TABLE leads ADD COLUMN last_touch_at INTEGER;
ALTER TABLE leads ADD COLUMN notes         TEXT;

CREATE INDEX IF NOT EXISTS idx_leads_status_created ON leads(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_follow_up      ON leads(follow_up_at);
