-- migrate:up
-- Stylist first looks (plan 2026-12-10, PR 3): drawing a workbench look on her, as app.looks
-- draws a suggestion's frame. Additive only: nothing deployed reads these yet.
-- - render_key: the rack a drawing was asked for (`frame:<frameKey>`); a drawing lands only while
--   the look still wants it, so an edit made while it draws leaves the picture stale, never wrong.
-- - render_claimed_at: when the drawing was asked for; a claim older than ten minutes is free.
-- - stood_on, stood_on_cell: which model the picture stands on, as looks records it, so the look
--   she is sent carries it and a later re-dress of hers anchors to the same person.
alter table app.stylist_looks
  add column render_key text check (char_length(render_key) <= 400),
  add column render_claimed_at timestamptz,
  add column stood_on text check (stood_on in ('twin', 'cell', 'robes')),
  add column stood_on_cell text check (char_length(stood_on_cell) between 1 and 64);

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
