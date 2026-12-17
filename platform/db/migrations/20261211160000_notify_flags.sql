-- migrate:up
-- One switch per email and push (Annie, 11 Dec 2026): only the welcome goes out; every other
-- one waits, off, until she has reviewed it and opens it in /admin/flags.
insert into app.feature_flags (key, enabled, description) values
  ('notify.welcome', true, 'Email: the welcome, on her first day'),
  ('notify.looks_ready', false, 'Email or push: her looks are ready (an idea she started)'),
  ('notify.first_piece', false, 'Email: day 0, four hours in with nothing filed'),
  ('notify.pick_one', false, 'Email: day 1, she kept none of the three ways'),
  ('notify.look_waiting', false, 'Email: a saved look waiting for her model'),
  ('notify.model_nudge', false, 'Push: day 2, file a model'),
  ('notify.five', false, 'Email: five pieces in, style a look'),
  ('notify.batch_nudge', false, 'Push: day 4, add pieces up to five'),
  ('notify.week_one', false, 'Email: day 6, her first week on paper'),
  ('notify.week_empty', false, 'Email: nothing planned this week'),
  ('notify.morning', false, 'Email or push: the 07:00 morning cue (only if she turned it on)'),
  ('notify.wore_it', false, 'Push: 19:00 Wore it? on a dressed day'),
  ('notify.receipt', false, 'Email: Robes read (or could not read) a receipt she forwarded')
on conflict (key) do nothing;

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
