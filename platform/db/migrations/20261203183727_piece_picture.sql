-- migrate:up
-- A wish filed from the Shop and saved to her wardrobe keeps the address of the catalogue's
-- picture of the piece (Annie, 3 Dec 2026: her Shop heels lost their picture on the way): shown
-- from the catalogue's CDN, never copied to our media, and the picture a drawn look shows the
-- image model. Nullable and unused by older code, so it is safe with the web tier and apps
-- already running.
alter table app.wardrobe_items
  add column picture_url text
    check (picture_url is null or (picture_url ~ '^https://' and char_length(picture_url) <= 2048));

-- Pieces already saved from a Shop wish take their wish's picture (adds only, never overwrites).
update app.wardrobe_items w
   set picture_url = wi.picture_url
  from app.wishlist_items wi
 where wi.promoted_item_id = w.id
   and wi.user_id = w.user_id
   and wi.picture_url is not null
   and w.picture_url is null;

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
