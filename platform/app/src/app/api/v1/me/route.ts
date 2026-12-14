import { ApiError } from '@robes/api';
import {
  EmptyInput,
  FirstRunCapture,
  FirstRunStep,
  Me,
  NotificationPrefs,
  UpdateMeInput,
} from '@robes/contracts';
import { countryOf, countryOfStorefront, currencyOf, currencyOfCountry } from '@robes/core/country';
import { type UserId, verifiedUserId } from '@robes/db';
import { repos } from '@/server/db';
import { route } from '@/server/route';

async function loadMe(id: string) {
  const profile = await repos.profiles.get(verifiedUserId(id));
  if (!profile) throw new ApiError('not_found');
  return {
    id: profile.id,
    email: profile.email,
    firstName: profile.firstName,
    lastName: profile.lastName,
    instagramHandle: profile.instagramHandle,
    locale: profile.locale,
    timezone: profile.timezone,
    currency: currencyOf(profile),
    country: countryOf(profile),
    homeCity: profile.homeCity,
    onboarded: profile.onboardedAt !== null,
    notifications: NotificationPrefs.parse(profile.notificationPrefs ?? {}),
    firstRun: {
      version: profile.firstRunVersion,
      step: FirstRunStep.safeParse(profile.firstRunStep).data ?? null,
      skipped: profile.firstRunSkipped.flatMap((s) => FirstRunCapture.safeParse(s).data ?? []),
    },
  };
}

// The country her App Store names, only while she has none of her own.
async function storefrontCountry(userId: UserId, storefront: string) {
  const country = countryOfStorefront(storefront);
  if (!country) return null;
  const profile = await repos.profiles.get(userId);
  return profile && profile.country === null ? country : null;
}

export const GET = route({
  auth: 'user',
  input: EmptyInput,
  output: Me,
  handler: ({ user }) => loadMe(user.id),
});

export const PATCH = route({
  auth: 'user',
  input: UpdateMeInput,
  output: Me,
  rateLimit: { key: 'me.update', limit: 30, windowSeconds: 60 },
  handler: async ({ user, input }) => {
    const userId = verifiedUserId(user.id);
    const { notifications, storefront, ...asked } = input;
    // Her App Store's country stands in for a country she has not picked (home country, 14 Dec).
    const fromStore = storefront ? await storefrontCountry(userId, storefront) : null;
    const picked = fromStore && !asked.country ? { ...asked, country: fromStore } : asked;
    // Her country brings its currency (one setting, home country 14 Dec).
    const fields = picked.country
      ? { ...picked, currency: currencyOfCountry(picked.country) }
      : picked;
    // A city she types replaces a device location: its coordinates would forecast the old place.
    const before = fields.homeCity === undefined ? null : await repos.profiles.get(userId);
    const moved = before !== null && (before?.homeCity ?? '') !== fields.homeCity;
    await repos.profiles.update(
      userId,
      moved ? { ...fields, homeLat: null, homeLon: null } : fields,
    );
    if (notifications) await repos.profiles.mergeNotificationPrefs(userId, notifications);
    return loadMe(user.id);
  },
});
