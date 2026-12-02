-- migrate:up
-- A wish filed from the Shop keeps the catalogue's id for the piece, so its page can ask whether
-- the shop still sells it (Shop, Wardrobe & Wishlist PRD, 2 Dec: "When there's no retailer") and
-- offer to find it again when it does not. Nullable and unused by older code, so it is safe with
-- the web tier and apps already running; wishes filed before it simply have none.
alter table app.wishlist_items
  add column shop_product_id text
    check (shop_product_id is null or char_length(shop_product_id) between 1 and 64);

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
