-- migrate:up
-- Stylist looks (plan 2026-12-10-stylist-first-looks), as Liberty asked after her first sends
-- (Annie, 15 Dec 2026). Additive for code still running: no column or value is taken away.

-- How each piece on a workbench look is worn ("untucked", "jumper over the shoulders"), keyed by
-- her piece's id or a piece to find's key, exactly as app.looks.styling is: the drawing reads it,
-- and Send copies it onto the look she gets.
alter table app.stylist_looks
  add column styling jsonb not null default '{}'
    check (jsonb_typeof(styling) = 'object' and pg_column_size(styling) <= 16384);

-- A set is no longer sent once (supersedes S9): after a send it stays open, the looks sent stay
-- on it as the record, and more looks can be added and sent. A set holds up to thirty looks.
alter table app.stylist_looks drop constraint stylist_looks_position_check;
alter table app.stylist_looks
  add constraint stylist_looks_position_check check (position between 0 and 29);

-- `sent_at` is now the last send, on an open set too.
alter table app.stylist_sets drop constraint stylist_sets_sent;
alter table app.stylist_sets
  add constraint stylist_sets_sent check (status <> 'sent' or sent_at is not null);

-- Sets already sent open again (the latest per account, where none is open), so styling goes on.
update app.stylist_sets s
set status = 'open'
where s.id in (
    select distinct on (user_id) id from app.stylist_sets
    where status = 'sent'
    order by user_id, sent_at desc
  )
  and not exists (
    select 1 from app.stylist_sets o where o.user_id = s.user_id and o.status = 'open'
  );

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
