-- migrate:up
-- Test pushes from Admin (Annie, 19 Dec 2026): an admin asks for one of the notify pushes on an
-- account's phones to check its words and where it opens. The web tier holds no Expo key, so the
-- request waits here and the notify tick (every 10 minutes) sends it. A test is never written to
-- app.notifications, so it never stops the real one.
-- Additive: older code never reads or writes it.
create table app.push_tests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users (id) on delete cascade,
  kind text not null check (kind in ('box_look', 'box_capsule', 'box_occasions', 'box_liberty',
    'liberty_ready')),
  -- The admin who asked: staff, not the account's owner. Kept if they leave (set null).
  requested_by uuid references app.users (id) on delete set null,
  -- Set by the tick: when it went, and to how many of her phones (0: none registered).
  sent_at timestamptz,
  devices smallint check (devices >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_tests_sent check ((sent_at is null) = (devices is null))
);
create index push_tests_pending_idx on app.push_tests (created_at) where sent_at is null;
select private.track_updates('app.push_tests');

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
