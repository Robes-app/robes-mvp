-- migrate:up
-- The wardrobe box's notifications (Annie, 15 Dec 2026): a push a day after her 5th, 15th, 30th
-- and 50th piece, and Liberty's looks ready by email and push. Each is seeded off and goes out
-- only once she opens it in /admin/flags. The five email and the day-4 batch push are retired:
-- the stage pushes replace them, and their switches stay (off) so old rows still read.
insert into app.feature_flags (key, enabled, description) values
  ('notify.box_look', false, 'Push: a day after her 5th piece'),
  ('notify.box_capsule', false, 'Push: a day after her 15th piece'),
  ('notify.box_occasions', false, 'Push: a day after her 30th piece'),
  ('notify.box_liberty', false, 'Push: a day after her 50th piece'),
  ('notify.liberty_ready', false, 'Email and push: Liberty''s three looks are in Suggested')
on conflict (key) do nothing;

update app.feature_flags set description = 'Retired: five pieces in is now the box_look push'
  where key = 'notify.five';
update app.feature_flags set description = 'Retired: the wardrobe box stage pushes replace it'
  where key = 'notify.batch_nudge';

-- The ledger takes the new kinds; the retired ones stay valid for the rows already sent.
alter table app.notifications drop constraint notifications_kind_check;
alter table app.notifications add constraint notifications_kind_check check (kind in (
  'looks_ready', 'look_waiting', 'borrowing', 'five', 'week_empty', 'morning', 'receipt',
  'account_deleted', 'export_ready', 'first_piece', 'pick_one', 'week_one', 'model_nudge',
  'batch_nudge', 'wore_it', 'welcome', 'box_look', 'box_capsule', 'box_occasions', 'box_liberty',
  'liberty_ready'));

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
