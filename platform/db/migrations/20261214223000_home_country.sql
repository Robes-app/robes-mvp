-- migrate:up
-- Her home country (iOS opening to English-speaking countries, 14 Dec 2026): picked by her in
-- Account, it decides her currency, °C or °F and the units her facts open in. Nullable with no
-- default: until she picks one her timezone stands in (`countryOf` in @robes/core/country), and
-- an older phone app never writes it.
-- Renumbered from 20261214100000, which it shared with look_render_anchor: dbmate keys a migration
-- by its version alone, so wherever look_render_anchor ran first this one was skipped. `if not
-- exists` lets it run again where it did apply under the old number.
alter table app.profiles
  add column if not exists country char(2) check (country ~ '^[A-Z]{2}$');

-- migrate:down
alter table app.profiles drop column country;
