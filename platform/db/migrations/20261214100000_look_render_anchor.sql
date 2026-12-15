-- migrate:up
-- A redraw keeps the picture she already has (avatar v20; Abby, 12 Dec 2026: a redraw after her bag
-- was swapped brought the dress back long and the necklace changed). A look on her model remembers
-- its last fresh picture and what it was drawn on: the model it stood on and its rack, each piece's
-- key, name, category and how it was worn. A redraw after a few changes sends that picture with the
-- changes since; a fresh draw replaces it. Both columns start empty, so a look drawn before this
-- simply draws fresh once.
alter table app.looks
  add column render_anchor_asset_id uuid,
  add column render_anchor jsonb
    check (
      render_anchor is null
      or (jsonb_typeof(render_anchor) = 'object' and octet_length(render_anchor::text) <= 20000)
    ),
  add foreign key (render_anchor_asset_id, user_id) references app.assets (id, user_id)
    on delete set null (render_anchor_asset_id);

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
