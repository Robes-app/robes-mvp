-- migrate:up
-- A Shop piece is on her wishlist once (10 Dec 2026: a heart whose answer was lost on a weak
-- connection had filed the wish, and a second tap filed another). The catalogue's id of the piece
-- is kept on the wish, and while that wish is on her list (not let go, not bought) the same piece
-- answers with it. Nullable and unread by older code, so it is safe with the web tier and the
-- apps already running; rows filed before keep none and are never matched.
alter table app.wishlist_items
  add column shop_product_id text
    check (shop_product_id is null or char_length(shop_product_id) between 1 and 64);
create unique index wishlist_items_shop_product_unique
  on app.wishlist_items (user_id, shop_product_id)
  where shop_product_id is not null and deleted_at is null and promoted_item_id is null;

-- The catalogue's record of a piece as Robes last read it, in one market, for an hour: a heart
-- files what her search just showed without asking the catalogue again, and a piece's page stands
-- when the catalogue doesn't answer. The catalogue's data, not hers: no user id, nor what she
-- searched for. Expired rows are cleared as new ones are written.
create table app.shop_products (
  product_id text not null check (char_length(product_id) between 1 and 64),
  country char(2) not null check (country ~ '^[A-Z]{2}$'),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  item jsonb not null check (jsonb_typeof(item) = 'object'),
  read_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (product_id, country, currency)
);
create index shop_products_expiry_idx on app.shop_products (expires_at);

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
