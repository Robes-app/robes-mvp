-- migrate:up
-- A wish filed from the Shop (its heart, or a look's Save) keeps the address of the catalogue's
-- picture of the piece: shown from the catalogue's CDN, never copied to our media. Nullable and
-- unused by older code, so it is safe with the web tier and apps already running.
alter table app.wishlist_items
  add column picture_url text
    check (picture_url is null or (picture_url ~ '^https://' and char_length(picture_url) <= 2048));

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
