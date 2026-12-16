-- migrate:up
-- Time of day on Home (PRD, 15 Dec 2026): a day's looks are Morning, Day or Evening. Widens the
-- slot's check to take 'morning'; every stored value stays valid, so the code and phone builds
-- already running are unaffected. Builds that predate Morning are served 'day' in its place
-- (app/src/server/plan-slots.ts).
alter table app.planned_days drop constraint planned_days_slot_check;
alter table app.planned_days
  add constraint planned_days_slot_check check (slot in ('morning', 'day', 'evening'));

-- migrate:down
-- Her morning looks are kept as they are (Robes never deletes or rewrites her data): the
-- narrower check returns `not valid`, so it guards new rows only.
alter table app.planned_days drop constraint planned_days_slot_check;
alter table app.planned_days
  add constraint planned_days_slot_check check (slot in ('day', 'evening')) not valid;
