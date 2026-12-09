-- migrate:up
-- Email link clicks (Annie, 8 Dec 2026): which links in an email she opened, through the signed
-- redirect at /l/:token. One row per click, append-only; no address, device or IP is kept.
-- Additive: older code never reads or writes it.
create table app.email_clicks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users (id) on delete cascade,
  -- The email's kind (notifications.kind) and the link's key in @robes/emails EMAIL_LINKS.
  kind text not null check (kind ~ '^[a-z][a-z_]{0,39}$'),
  link text not null check (link ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  created_at timestamptz not null default now()
);
create index email_clicks_kind_idx on app.email_clicks (kind, created_at desc);
create index email_clicks_user_idx on app.email_clicks (user_id, created_at desc);

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
