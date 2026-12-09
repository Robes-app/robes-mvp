-- migrate:up
-- Annie's welcome (7 Dec 2026): one email on her first day, with the six first steps and their videos.
alter table app.notifications drop constraint notifications_kind_check;
alter table app.notifications add constraint notifications_kind_check check (kind in (
  'looks_ready', 'look_waiting', 'borrowing', 'five', 'week_empty', 'morning', 'receipt',
  'account_deleted', 'export_ready', 'first_piece', 'pick_one', 'week_one', 'model_nudge',
  'batch_nudge', 'wore_it', 'welcome'));

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
