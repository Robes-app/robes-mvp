-- migrate:up
-- The Shop's search (look prompt PRD H) ships shut: admins open it in /admin/flags once the
-- environment holds its catalogue key.
insert into app.feature_flags (key, enabled, description)
values ('shop', false, 'The Shop: search pieces to buy (GET /shop/search)')
on conflict (key) do nothing;

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
