import { GENDER_IDENTITIES, HAIR_SWATCHES } from '@robes/core/avatar';
import { COLOUR_FAMILY_IDS, PATTERNS, SHADE_IDS } from '@robes/core/colour';
import { COUNTRIES } from '@robes/core/country';
import { STYLE_TYPE_NAMES } from '@robes/core/style-dna';
import { isTimeZone, TIMEZONE_MAX } from '@robes/core/timezone';
import { z } from 'zod';

const name = z.string().trim().max(60);

// You › Notifications; missing keys read as the default so new kinds need no migration.
export const NotificationPrefs = z.object({
  looksReady: z.boolean().default(true),
  // Off until she asks for it (beta: the morning line is opt-in, never on by default).
  morningCue: z.boolean().default(false),
  // On until she turns them off (Annie, 17 Dec 2026), like the looks-ready and receipt notes.
  nudges: z.boolean().default(true),
  receipts: z.boolean().default(true),
});
export type NotificationPrefs = z.infer<typeof NotificationPrefs>;

// Getting to know you (onboarding PRD, 17 Nov): four questions, then the capture steps, each
// skippable. Version 2 is the new flow; every account below it walks the flow once more.
export const FIRST_RUN_VERSION = 2;
export const FIRST_RUN_QUESTIONS = ['name', 'identity', 'styles', 'brands'] as const;
export const FIRST_RUN_CAPTURES = ['looks', 'pieces', 'twin', 'outfit'] as const;
export const FIRST_RUN_STEPS = [...FIRST_RUN_QUESTIONS, ...FIRST_RUN_CAPTURES] as const;
export const FirstRunStep = z.enum(FIRST_RUN_STEPS);
export type FirstRunStep = z.infer<typeof FirstRunStep>;
export const FirstRunCapture = z.enum(FIRST_RUN_CAPTURES);
export type FirstRunCapture = z.infer<typeof FirstRunCapture>;
// The steps she walks: the digital twin is out of the flow (Annie, 18 Nov: slow, and without her
// facts it falls short); it stays above so a profile left on it still reads, and resumes on
// Today's outfit. Her twin is made from You.
export type FirstRunFlowStep = Exclude<FirstRunStep, 'twin'>;
export const FIRST_RUN_FLOW: readonly FirstRunFlowStep[] = FIRST_RUN_STEPS.filter(
  (s): s is FirstRunFlowStep => s !== 'twin',
);
export const firstRunResume = (s: FirstRunStep): FirstRunFlowStep => (s === 'twin' ? 'outfit' : s);

export const Me = z.object({
  id: z.uuid(),
  email: z.string(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  instagramHandle: z.string().nullable(),
  locale: z.string(),
  timezone: z.string(),
  currency: z.string(),
  // Her home country: the one she picked, else her timezone's; null outside the countries Robes
  // knows. It decides °C or °F (temperatureUnitOf); her currency already follows it. Defaulted, so
  // an older server's /me still parses.
  country: z.enum(COUNTRIES).nullable().default(null),
  homeCity: z.string().nullable(),
  onboarded: z.boolean(),
  notifications: NotificationPrefs,
  // Getting to know you (onboarding PRD, 17 Nov). Defaulted across version skew, so an
  // older server's /me still parses (and reads as a flow never finished).
  firstRun: z
    .object({
      // The flow she finished; below FIRST_RUN_VERSION she walks it (again) on the phone.
      version: z.number().int().nullable(),
      // Where she was, so leaving and returning resumes there (R-S3).
      step: FirstRunStep.nullable(),
      skipped: z.array(FirstRunCapture),
    })
    .default({ version: null, step: null, skipped: [] }),
});
export type Me = z.infer<typeof Me>;

// Which flagged doors her clients show (GET /me/features); flags themselves stay server-side.
// `shop` is absent from a server older than the Shop: off.
export const Features = z.object({ trips: z.boolean(), shop: z.boolean().default(false) });
export type Features = z.infer<typeof Features>;

export const UpdateMeInput = z
  .object({
    firstName: name.min(1),
    lastName: name,
    instagramHandle: z.string().regex(/^[A-Za-z0-9._]{1,30}$/),
    locale: z.string().max(20),
    // An IANA name Intl can read: a bad one would break every "today" she loads.
    timezone: z.string().max(TIMEZONE_MAX).refine(isTimeZone),
    currency: z.string().regex(/^[A-Z]{3}$/),
    // Picking a country also sets her currency to its own.
    country: z.enum(COUNTRIES),
    // Her App Store account's country (StoreKit, alpha-3: "USA"), sent by the iPhone: it sets her
    // country only while she has none, so her own pick always stands. Never stored as sent.
    storefront: z.string().regex(/^[A-Za-z]{3}$/),
    homeCity: z.string().trim().max(120),
    notifications: z.object(NotificationPrefs.shape).partial().strict(),
  })
  .partial();
export type UpdateMeInput = z.infer<typeof UpdateMeInput>;

// Her device's position, sent only after she allowed it; the server keeps ~1 km of it.
export const UpdateLocationInput = z
  .object({
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
  })
  .strict();
export type UpdateLocationInput = z.infer<typeof UpdateLocationInput>;

export const OnboardingComplete = z.object({ onboardedAt: z.iso.datetime() });

export const DeletionRequest = z.object({
  status: z.enum(['requested', 'running', 'completed', 'failed']),
  requestedAt: z.iso.datetime(),
});
export type DeletionRequest = z.infer<typeof DeletionRequest>;

export const DeletionStatus = z.object({ request: DeletionRequest.nullable() });
export type DeletionStatus = z.infer<typeof DeletionStatus>;

// Typed confirmation so a stray tap can't request deletion.
export const RequestDeletionInput = z.object({ confirm: z.literal('DELETE') });

// You › Style: her colour and silhouette reads (render shapes come from @robes/core/style-dna).
const Swatch = z.object({ name: z.string(), hex: z.string() });
export const ColourProfile = z.object({
  season: z.string(),
  undertone: z.string(),
  contrast: z.string(),
  summary: z.string(),
  undertone_note: z.string(),
  palette: z.array(z.string()),
  neutrals: z.array(Swatch),
  best_colours: z.array(Swatch),
  avoid_colours: z.array(Swatch),
  avoid_note: z.string(),
  proof_best: z.string(),
  proof_less: z.string(),
  seen_on_you: z.array(z.object({ lifts: z.string(), flattens: z.string() })),
  metals: z.array(z.object({ name: z.string(), hexes: z.array(z.string()) })),
  metals_note: z.string(),
  // Set once she picks a season by hand: what her photograph read, so the list stays anchored.
  read_season: z.string().optional(),
});
export const SilhouetteProfile = z.object({
  body_type: z.string(),
  summary: z.string(),
  traits: z.array(z.string()),
  dress_silhouettes: z.array(z.object({ name: z.string(), note: z.string() })),
  neckline_recommendations: z.array(z.string()),
  styling_tips: z.array(z.string()),
});

const colourList = z.array(z.string().trim().min(1).max(40)).max(30);
export const StyleOverrides = z.object({
  lovedColors: colourList.optional(),
  rejectedColors: colourList.optional(),
  measurements: z.record(z.string().max(30), z.string().trim().max(30)).optional(),
});
export type StyleOverrides = z.infer<typeof StyleOverrides>;

// Her colours and prints (legacy a61f211): -1 avoid, 1 love, a missing key is no view; a shade
// she set overrides its family.
const ids = (list: readonly string[]) => z.enum(list as [string, ...string[]]);
const pref = z.union([z.literal(-1), z.literal(1)]);
const styleName = z.enum(STYLE_TYPE_NAMES as [string, ...string[]]);
export const Palette = z.object({
  fam: z.partialRecord(ids(COLOUR_FAMILY_IDS), pref),
  // A shade may say No view (0) under a family she loves or avoids.
  shade: z.partialRecord(ids(SHADE_IDS), z.union([pref, z.literal(0)])),
  print: z.partialRecord(ids(PATTERNS.filter((p) => p.pref).map((p) => p.id)), pref),
});

// Getting to know you (onboarding, 30 Oct): saved once, on Get started. Every answer but her name
// (already saved) is optional, and an older phone build finishes with none.
export const CompleteOnboardingInput = z
  .object({
    identity: z.enum(GENDER_IDENTITIES),
    // Style names, in tap order: either set's, mapped into her wearer's set by the server (v2).
    styles: z.array(styleName).max(8),
    brands: z.array(z.string().trim().min(1).max(80)).max(40),
    // Love (1) or avoid (-1) by colour family; a missing family is no view.
    colours: z.partialRecord(ids(COLOUR_FAMILY_IDS), pref),
    // The eight-step flow's finish (onboarding PRD): the version she walked. Sent with no answers,
    // which were already saved on Brands (me.onboarding.save); without it, the old finish.
    firstRun: z.number().int().min(1).max(100),
  })
  .partial()
  .strict();
export type CompleteOnboardingInput = z.infer<typeof CompleteOnboardingInput>;

// As she goes through the eight steps (onboarding PRD R-4.2, R-S3): where she is, which capture
// steps she skipped, and on Brands her answers — saved, but she is not onboarded until she
// reaches Home. Answers sent here replace what the profile holds (a re-run asks them again).
export const SaveOnboardingInput = z
  .object({
    step: FirstRunStep,
    skipped: z.array(FirstRunCapture).max(FIRST_RUN_CAPTURES.length),
    identity: z.enum(GENDER_IDENTITIES),
    styles: z.array(styleName).max(8),
    brands: z.array(z.string().trim().min(1).max(80)).max(40),
  })
  .partial()
  .strict();
export type SaveOnboardingInput = z.infer<typeof SaveOnboardingInput>;
export type Palette = z.infer<typeof Palette>;

export const StyleProfile = z.object({
  colour: ColourProfile.nullable(),
  silhouette: SilhouetteProfile.nullable(),
  overrides: z.object({
    lovedColors: z.array(z.string()),
    rejectedColors: z.array(z.string()),
    measurements: z.record(z.string(), z.string()),
  }),
  // Defaulted across version skew, so an older server's response still parses.
  palette: Palette.default({ fam: {}, shade: {}, print: {} }),
  updatedAt: z.iso.datetime().nullable(),
});
export type StyleProfile = z.infer<typeof StyleProfile>;

export const AnalyseStyleInput = z.object({
  kind: z.enum(['colour', 'silhouette']),
  // A `headshot` upload for colour, a `full_length` upload for silhouette.
  assetId: z.uuid(),
});
export type AnalyseStyleInput = z.infer<typeof AnalyseStyleInput>;

// SEC-81: her data as one JSON file, built within minutes; the link lasts 7 days.
export const DataExport = z.object({
  id: z.uuid(),
  status: z.enum(['requested', 'running', 'ready', 'expired', 'failed']),
  requestedAt: z.iso.datetime(),
  readyAt: z.iso.datetime().nullable(),
  expiresAt: z.iso.datetime().nullable(),
  // Signed for at most an hour; fetch the status again for a fresh one.
  downloadUrl: z.url().nullable(),
});
export type DataExport = z.infer<typeof DataExport>;

export const DataExportStatus = z.object({ export: DataExport.nullable() });
export type DataExportStatus = z.infer<typeof DataExportStatus>;

// Native push (M7): an Expo push token for this device.
export const ExpoPushToken = z
  .string()
  .regex(/^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]{10,100}\]$/);
export const RegisterPushTokenInput = z.object({
  expoToken: ExpoPushToken,
  platform: z.enum(['ios', 'android']),
  appVersion: z
    .string()
    .regex(/^\d+(\.\d+)*$/)
    .max(32)
    .optional(),
});
export const PushTokenParams = z.object({ token: ExpoPushToken });

// A failure the native app met and showed her (or swallowed), reported so it reaches the server's
// logs even when PostHog is off. Short, no free text from her: the error's own name and message.
export const ReportClientErrorInput = z.object({
  where: z.string().trim().min(1).max(60),
  name: z.string().max(60),
  message: z.string().max(300),
  appVersion: z
    .string()
    .regex(/^\d+(\.\d+)*$/)
    .max(32),
  analytics: z.boolean(),
});
export type ReportClientErrorInput = z.infer<typeof ReportClientErrorInput>;

// You › Your model (M6 task 1): her picks over what her photo reads say. The swatches are data for
// the pickers; the cell is the shared reference portrait her looks are rendered on.
export const ModelPresence = z.enum(GENDER_IDENTITIES);
const stop = z.number().int().min(-2).max(2).nullable();
const hair = z
  .number()
  .int()
  .min(0)
  .max(HAIR_SWATCHES.length - 1);
// Which of the five Robes models (plan 2026-11-05); null = never chosen, the first stands.
export const RobesModelN = z.number().int().min(1).max(5);
// His third scale is the waist (24 Nov); hers the hips. Each reads null where it is not offered.
export const TwinAdj = z.object({ shoulders: stop, bust: stop, hips: stop, waist: stop });
export type TwinAdj = z.infer<typeof TwinAdj>;

export const Model = z.object({
  filed: z.boolean(),
  presence: ModelPresence,
  skin: z.number().int().min(0).max(7),
  hair,
  line: z.enum(['soft', 'straight']).nullable(),
  frame: z.enum(['fuller', 'narrower']).nullable(),
  source: z.enum(['read', 'mixed', 'hand']),
  reads: z.object({ colour: z.boolean(), silhouette: z.boolean() }),
  cellId: z.string(),
  cell: z.object({
    status: z.enum(['none', 'pending', 'ready', 'failed']),
    // Signed for the caller; null until the portrait exists.
    imageUrl: z.url().nullable(),
  }),
  swatches: z.object({ skin: z.array(z.string()), hair: z.array(z.string()) }),
  // Whether skin and hair are hand picks over what her close-up shows.
  skinSet: z.boolean(),
  hairSet: z.boolean(),
  // The twin's three sliders (−2…+2); null on a scale is "from your facts".
  adj: TwinAdj,
  // Her close-up, signed for her alone; null until one is on file.
  closeUpUrl: z.url().nullable(),
  // Her digital twin: drawn from her close-up and her line. `current` is false while a twin drawn
  // from older inputs still stands (shown until the redraw lands).
  twin: z.object({
    status: z.enum(['none', 'pending', 'ready', 'failed']),
    current: z.boolean(),
    imageUrl: z.url().nullable(),
  }),
  // What a new look stands on in the composer (plan 2026-11-05 §2.3): her twin, else the cell she
  // built by hand, else a Robes model (`generic`, kept for installed builds). Signed; null until
  // that portrait exists.
  stand: z
    .object({
      imageUrl: z.url().nullable(),
      generic: z.boolean(),
      on: z.enum(['twin', 'cell', 'robes']).optional(),
    })
    .optional(),
  // The Robes model she chose on the home band or her model page; null = never chosen.
  preset: RobesModelN.nullable().default(null),
  // The five Robes models for her wearer (plan 2026-11-05): each a catalog cell with its portrait
  // once drawn. Defaulted across version skew, so an older server's response still parses.
  robesModels: z
    .array(
      z.object({
        id: z.string(),
        n: RobesModelN,
        imageUrl: z.url().nullable(),
        status: z.enum(['none', 'pending', 'ready', 'failed']),
      }),
    )
    .default([]),
  // The three legacy generic cells, for phone builds installed before the Robes models; nothing
  // new reads it. Retire one release after the band moved to `robesModels`.
  generics: z.array(z.object({ id: z.string(), imageUrl: z.url().nullable() })).optional(),
});
export type Model = z.infer<typeof Model>;

export const UpdateModelInput = z
  .object({
    presence: ModelPresence,
    skin: z.number().int().min(0).max(7),
    hair,
    line: z.enum(['soft', 'straight']).nullable(),
    frame: z.enum(['fuller', 'narrower']).nullable(),
    // A scale moved, or {} back to her facts.
    adj: TwinAdj.partial().strict(),
    // A Robes model chosen (her looks stand on it), or null for her own twin or cell again.
    preset: RobesModelN.nullable(),
  })
  .partial()
  .strict();
export type UpdateModelInput = z.infer<typeof UpdateModelInput>;
