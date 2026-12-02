-- OPTIONAL, only if Hassan decides to (prepared 2 Dec 2026, not run).
-- The three studio-era posts still pitch engagements ("scope call", "in production"
-- for clients). This hides them from /writing/, the RSS feed and the sitemap
-- without deleting anything. published_at is kept, so undo is:
--   UPDATE posts SET status = 'published' WHERE slug IN (...same three...);
-- Run with:
--   XDG_CONFIG_HOME="$HOME/.config/wrangler-codantrix" npx wrangler d1 execute codantrix-labs-db --remote --file=./schema/2026-12-02_unpublish-studio-posts.sql
UPDATE posts SET status = 'draft', updated_at = CAST(strftime('%s','now') AS INTEGER) * 1000
WHERE slug IN ('we-end-in-a-deploy', 'the-6k-tpm-rule-of-free-llm-stacks', 'build-vs-buy-agent-platforms-in-2026')
  AND status = 'published';
