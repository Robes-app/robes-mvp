-- migrate:up
-- A stylist's sent set is a suggested-look set (plan 2026-12-10 §5.5). Sends before 11 Dec 2026
-- wrote its record without the `set` mark, so her Home read it as an idea and failed to load.
-- This adds the mark (and an empty image list) to those records alone; nothing else changes.
update app.artifacts
set data = data || '{"set": true, "images": []}'::jsonb
where type = 'idea'
  and data->>'source' = 'stylist'
  and not (data ? 'set');

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
