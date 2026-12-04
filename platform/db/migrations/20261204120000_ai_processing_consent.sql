-- migrate:up
-- Her yes to Google Gemini reading her photos, receipts and sizes (App Store 5.1.2(i), 4 Dec
-- 2026), asked once before her first upload. Widening the check is additive: code and phone
-- builds from before it never write 'ai_processing', and read only the kinds they know.
alter table app.consents drop constraint consents_kind_check;
alter table app.consents
  add constraint consents_kind_check
  check (kind in (
    'analytics', 'replay', 'marketing_email', 'photo_analysis', 'look_sharing', 'recordings',
    'ai_processing'
  ));

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
