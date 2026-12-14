import { sql, type Updateable } from 'kysely';
import type { Db } from '../client';
import type { Profiles } from '../database.types';
import type { UserId } from '../ids';

// The only profile columns a user may change; everything else is server-owned (SEC-10).
export const EDITABLE_PROFILE_FIELDS = [
  'firstName',
  'lastName',
  'mobile',
  'genderIdentity',
  'styleIcons',
  'styleArchetypes',
  'budget',
  'annualSpend',
  'splurgeCategories',
  'wardrobeDescription',
  'instagramHandle',
  'notificationPrefs',
  'avatarPrefs',
  'locale',
  'timezone',
  'currency',
  'country',
  'homeCity',
  'homeLat',
  'homeLon',
] as const;
export type ProfilePatch = Pick<Updateable<Profiles>, (typeof EDITABLE_PROFILE_FIELDS)[number]>;

function pickEditable(patch: ProfilePatch): ProfilePatch {
  const out: Record<string, unknown> = {};
  for (const key of EDITABLE_PROFILE_FIELDS) if (patch[key] !== undefined) out[key] = patch[key];
  return out as ProfilePatch;
}

// What onboarding asks (identity, styles, brands, colours), already cleaned by the route.
export interface OnboardingAnswers {
  genderIdentity?: string;
  styleArchetypes?: string[];
  styleBrands?: string[];
  colourFamilies?: Record<string, 1 | -1>;
}

// Where she is in the eight-step flow and, from Brands, her answers (cleaned by the route).
export interface FirstRunProgress {
  step?: string;
  skipped?: string[];
  genderIdentity?: string;
  styleArchetypes?: string[];
  styleBrands?: string[];
}

export function profilesRepo(db: Db) {
  return {
    get(userId: UserId) {
      return db
        .selectFrom('profiles')
        .innerJoin('users', 'users.id', 'profiles.id')
        .selectAll('profiles')
        .select(['users.email', 'users.emailVerified'])
        .where('profiles.id', '=', userId)
        .executeTakeFirst();
    },

    async update(userId: UserId, patch: ProfilePatch) {
      const values = pickEditable(patch);
      if (Object.keys(values).length === 0) return this.get(userId);
      await db.updateTable('profiles').set(values).where('id', '=', userId).execute();
      return this.get(userId);
    },

    // Merged in SQL so two toggles saved at once both stick.
    async mergeNotificationPrefs(userId: UserId, patch: Record<string, boolean>): Promise<void> {
      await db
        .updateTable('profiles')
        .set({ notificationPrefs: sql`notification_prefs || ${JSON.stringify(patch)}::jsonb` })
        .where('id', '=', userId)
        .execute();
    },

    // Later on a home step: it stands down for a day (merged so two taps both stick).
    async snoozeHome(userId: UserId, step: string, at: Date): Promise<Record<string, string>> {
      const row = await db
        .updateTable('profiles')
        .set({
          homeSnoozes: sql`home_snoozes || jsonb_build_object(${step}::text, ${at.toISOString()}::text)`,
        })
        .where('id', '=', userId)
        .returning('homeSnoozes')
        .executeTakeFirst();
      return (row?.homeSnoozes ?? {}) as Record<string, string>;
    },

    // The eight-step flow as she goes (onboarding PRD): the step she reached, the capture steps
    // she skipped, and — on Brands — her answers, which replace what the profile holds (a re-run
    // asks them again, prefilled). Never marks her onboarded: that waits for Home.
    async saveFirstRun(userId: UserId, progress: FirstRunProgress): Promise<boolean> {
      const { step, skipped, ...answers } = progress;
      const set = {
        ...Object.fromEntries(Object.entries(answers).filter(([, v]) => v !== undefined)),
        ...(step !== undefined ? { firstRunStep: step } : {}),
        ...(skipped !== undefined ? { firstRunSkipped: [...new Set(skipped)] } : {}),
      };
      if (Object.keys(set).length === 0) return (await this.get(userId)) !== undefined;
      const row = await db
        .updateTable('profiles')
        .set(set)
        .where('id', '=', userId)
        .returning('id')
        .executeTakeFirst();
      return row !== undefined;
    },

    // Her onboarding answers and the moment she finished, in one write. Answers land only on the
    // first finish, so a late retry never overwrites what she has since changed in You. With
    // `firstRun` (the eight-step flow's finish) the version she walked is kept too, and her step
    // cleared; a re-run finishes an account that was onboarded already.
    async completeOnboarding(
      userId: UserId,
      answers: OnboardingAnswers = {},
      firstRun?: number,
    ): Promise<Date | null> {
      return db.transaction().execute(async (trx) => {
        const current = await trx
          .selectFrom('profiles')
          .select(['onboardedAt', 'firstRunVersion'])
          .where('id', '=', userId)
          .forUpdate()
          .executeTakeFirst();
        if (!current) return null;
        if (firstRun !== undefined && (current.firstRunVersion ?? 0) < firstRun) {
          await trx
            .updateTable('profiles')
            .set({ firstRunVersion: firstRun, firstRunStep: null })
            .where('id', '=', userId)
            .execute();
        }
        if (current.onboardedAt) return current.onboardedAt;
        const { colourFamilies, ...profile } = answers;
        const set = Object.fromEntries(
          Object.entries(profile).filter(([, v]) => v !== undefined),
        ) as Omit<OnboardingAnswers, 'colourFamilies'>;
        const row = await trx
          .updateTable('profiles')
          .set({ ...set, onboardedAt: sql<Date>`now()` })
          .where('id', '=', userId)
          .returning('onboardedAt')
          .executeTakeFirstOrThrow();
        if (colourFamilies && Object.keys(colourFamilies).length > 0) {
          const fam = JSON.stringify(colourFamilies);
          // Her families join whatever palette stands; shades and prints are left as they are.
          await trx
            .insertInto('styleProfiles')
            .values({
              userId,
              palette: JSON.stringify({ fam: colourFamilies, shade: {}, print: {} }),
            })
            .onConflict((oc) =>
              oc.column('userId').doUpdateSet({
                palette: sql`jsonb_set(
                  coalesce(style_profiles.palette, '{}'::jsonb),
                  '{fam}',
                  coalesce(style_profiles.palette -> 'fam', '{}'::jsonb) || ${fam}::jsonb
                )`,
                userOverrides: sql`style_profiles.user_overrides - 'loved_colors' - 'rejected_colors'`,
              }),
            )
            .execute();
        }
        return row.onboardedAt;
      });
    },
  };
}
