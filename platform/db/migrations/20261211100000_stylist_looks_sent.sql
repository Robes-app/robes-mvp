-- migrate:up
-- Stylist first looks (plan 2026-12-10): Send takes the looks Liberty ticks, one, two or three
-- (Annie, 11 Dec). Each sent workbench look names the look it became in her account, so the
-- workbench marks what went and the readout (§5.6) follows it. Additive: nothing deployed reads it.
alter table app.stylist_looks
  add column sent_look_id uuid,
  add foreign key (sent_look_id, user_id) references app.looks (id, user_id)
    on delete set null (sent_look_id);

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
