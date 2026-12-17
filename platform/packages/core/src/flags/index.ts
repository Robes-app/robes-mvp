// Kill switches and rollouts; every key a route can reference must be seeded here.
// Seeded by the reference-data migration (generated; never edit once applied).
export const FEATURE_FLAGS = {
  'jobs.fake': { enabled: true, description: 'Fake generation job used by platform smoke tests' },
  uploads: { enabled: true, description: 'Direct photo uploads' },
  'wardrobe.analyse': { enabled: true, description: 'AI read of a wardrobe photo' },
  'looks.generate': { enabled: true, description: 'Style a piece' },
  'today.generate': { enabled: true, description: 'Style it for today' },
  signups: { enabled: true, description: 'New account sign-ups' },
} as const;

// Flags added after the baseline; each is seeded by its own migration (named alongside).
export const ADDED_FEATURE_FLAGS = {
  // 20261015400000_trips_flag: hidden for the MVP launch, as on legacy beta (2eacfb4).
  trips: { enabled: false, description: 'Trips (travel edit) and every door to them' },
  // 20261016500000_paid_route_flags: kill switches for paid routes that had none, seeded on.
  'style.brief': {
    enabled: true,
    description:
      'Robes reads her wardrobe for her Style DNA brief (POST /me/dna/read, style_brief job)',
  },
  'style.analyse': {
    enabled: true,
    description: 'Colour and silhouette reads of her photos (POST /me/style/analyse)',
  },
  'imports.link': {
    enabled: true,
    description: 'Paste a shop link to import a piece (POST /imports/link)',
  },
  'model.portraits': {
    enabled: true,
    description:
      'Draw a new model portrait when her picks need one (avatar_cell job; picks still save when off)',
  },
  // 20261102203200_home_diary_flag: seeded for the diary home's rollout; retired the same day
  // (plan 2026-11-02 P4) — both clients render the diary, so nothing reads it.
  'home.diary': {
    enabled: false,
    description: 'Retired: home as the OOTD diary ships to every client',
  },
  // 20261130120000_shop_flag: the Shop's search (look prompt PRD H), off until its catalogue key
  // is set in an environment and an admin opens it.
  shop: { enabled: false, description: 'The Shop: search pieces to buy (GET /shop/search)' },
  // 20261211160000_notify_flags: one switch per email and push (Annie, 11 Dec 2026). Only the
  // welcome is seeded on; each other one stays off until she has reviewed it and opens it here.
  'notify.welcome': { enabled: true, description: 'Email: the welcome, on her first day' },
  'notify.looks_ready': {
    enabled: false,
    description: 'Email or push: her looks are ready (an idea she started)',
  },
  'notify.first_piece': {
    enabled: false,
    description: 'Email: day 0, four hours in with nothing filed',
  },
  'notify.pick_one': {
    enabled: false,
    description: 'Email: day 1, she kept none of the three ways',
  },
  'notify.look_waiting': {
    enabled: false,
    description: 'Email: a saved look waiting for her model',
  },
  'notify.model_nudge': { enabled: false, description: 'Push: day 2, file a model' },
  // Retired by 20261215100000_box_notify_flags: the wardrobe box's stage pushes replace both.
  'notify.five': {
    enabled: false,
    description: 'Retired: five pieces in is now the box_look push',
  },
  'notify.batch_nudge': {
    enabled: false,
    description: 'Retired: the wardrobe box stage pushes replace it',
  },
  'notify.week_one': { enabled: false, description: 'Email: day 6, her first week on paper' },
  'notify.week_empty': { enabled: false, description: 'Email: nothing planned this week' },
  'notify.morning': {
    enabled: false,
    description: 'Email or push: the 07:00 morning cue (only if she turned it on)',
  },
  'notify.wore_it': { enabled: false, description: 'Push: 19:00 Wore it? on a dressed day' },
  'notify.receipt': {
    enabled: false,
    description: 'Email: Robes read (or could not read) a receipt she forwarded',
  },
  // 20261215100000_box_notify_flags: the wardrobe box's moments (Annie, 15 Dec 2026), seeded off.
  'notify.box_look': { enabled: false, description: 'Push: a day after her 5th piece' },
  'notify.box_capsule': { enabled: false, description: 'Push: a day after her 15th piece' },
  'notify.box_occasions': { enabled: false, description: 'Push: a day after her 30th piece' },
  'notify.box_liberty': { enabled: false, description: 'Push: a day after her 50th piece' },
  'notify.liberty_ready': {
    enabled: false,
    description: "Email and push: Liberty's three looks are in Suggested",
  },
} as const;

// The switch for one email or push kind (Admin › Flags). Unknown kinds have no flag: off.
export const notifyFlag = (kind: string): FeatureFlag => `notify.${kind}` as FeatureFlag;

export type FeatureFlag = keyof typeof FEATURE_FLAGS | keyof typeof ADDED_FEATURE_FLAGS;

// Flags the clients read to show or hide doors (GET /me/features).
export const CLIENT_FLAGS = ['trips', 'shop'] as const satisfies readonly FeatureFlag[];
export type ClientFlag = (typeof CLIENT_FLAGS)[number];
