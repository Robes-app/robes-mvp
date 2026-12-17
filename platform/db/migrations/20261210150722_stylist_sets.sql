-- migrate:up
-- Stylist first looks (plan 2026-12-10-stylist-first-looks): Liberty builds three looks for one
-- account from an admin workbench and sends them as suggestions. Until she sends them they live
-- here, never in app.looks, so no read path of hers can show a half-built look (S1).
-- Additive only: no code deployed before this reads these tables or writes the new values.

-- One account's set, from the claim to the send. One open set per account at a time; a sent set
-- stays as the record that the account has had one (S9).
create table app.stylist_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'sent', 'abandoned')),
  -- The stylist working it: staff, not the account's owner. Kept if she leaves (set null).
  claimed_by uuid references app.users (id) on delete set null,
  sent_at timestamptz,
  -- The generation record the sent looks carry as looks.set_id.
  sent_set_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (sent_set_id, user_id) references app.artifacts (id, user_id)
    on delete set null (sent_set_id),
  constraint stylist_sets_sent check ((status = 'sent') = (sent_at is not null))
);
create unique index stylist_sets_one_open on app.stylist_sets (user_id) where status = 'open';
create index stylist_sets_status_idx on app.stylist_sets (status, created_at desc);
select private.track_updates('app.stylist_sets');

-- The three looks of a set, as Liberty builds them. Pieces are her wardrobe's ids; proposals are
-- the generator's proposal shape, so a sent look behaves exactly as a set Robes made (S4).
create table app.stylist_looks (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null,
  user_id uuid not null references app.users (id) on delete cascade,
  position smallint not null check (position between 0 and 2),
  -- Read whole on a Lookbook tile (robesLookName, 22 characters).
  name text not null default '' check (char_length(name) <= 22),
  note text check (char_length(note) <= 2000),
  pieces jsonb not null default '[]'
    check (jsonb_typeof(pieces) = 'array' and jsonb_array_length(pieces) <= 20),
  proposals jsonb not null default '[]'
    check (jsonb_typeof(proposals) = 'array' and jsonb_array_length(proposals) <= 20
      and pg_column_size(proposals) <= 65536),
  -- Wear it for, as the Lookbook's chips read them.
  tags text[] not null default '{}'
    check (cardinality(tags) <= 2 and array_position(tags, null) is null),
  seasons text[] not null default '{}'
    check (seasons <@ array['spring', 'summer', 'autumn', 'winter']::text[]),
  -- The look drawn on her, under her own id; frame_key is the rack it shows (stale once it moves).
  frame_asset_id uuid,
  frame_key text check (char_length(frame_key) <= 400),
  render_status text check (render_status in ('pending', 'ready', 'failed')),
  render_job_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (set_id, position),
  foreign key (set_id, user_id) references app.stylist_sets (id, user_id) on delete cascade,
  foreign key (frame_asset_id, user_id) references app.assets (id, user_id)
    on delete set null (frame_asset_id)
);
create index stylist_looks_user_idx on app.stylist_looks (user_id);
select private.track_updates('app.stylist_looks');

-- A sent look is a suggestion signed Robes (S2). `looks.source` is free text in the contract, so
-- installed phone builds read the new value unchanged.
alter table app.looks drop constraint looks_source_check;
alter table app.looks
  add constraint looks_source_check
  check (source in ('wear', 'manual', 'variant', 'generated', 'today', 'travel', 'capture', 'seed',
    'stylist'));

-- The stylist: staff who reach the styling workbench and nothing else of /admin.
alter table app.admin_users drop constraint admin_users_role_check;
alter table app.admin_users
  add constraint admin_users_role_check check (role in ('admin', 'support', 'analyst', 'stylist'));

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
