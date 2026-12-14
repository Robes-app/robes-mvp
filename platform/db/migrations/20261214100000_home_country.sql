-- migrate:up
-- Her home country (iOS opening to English-speaking countries, 14 Dec 2026): picked by her in
-- Account, it decides her currency, °C or °F and the units her facts open in. Nullable with no
-- default: until she picks one her timezone stands in (`countryOf` in @robes/core/country), and
-- an older phone app never writes it.
alter table app.profiles
  add column country char(2) check (country ~ '^[A-Z]{2}$');

-- migrate:down
alter table app.profiles drop column country;
