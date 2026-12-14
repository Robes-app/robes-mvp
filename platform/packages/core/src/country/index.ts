// Her home country (iOS opening to English-speaking countries, Annie 14 Dec 2026): the one setting
// that decides what Robes shows her by default — the currency prices open in, °C or °F, and the
// units her facts read in (`countryUnits` in `@robes/core/style-dna`). Every default yields to
// what she picks herself. Until she names a country, her timezone (which follows her device)
// stands in for it; a timezone outside these countries leaves the house defaults.

export const COUNTRIES = ['GB', 'IE', 'US', 'CA', 'AU', 'NZ'] as const;
export type Country = (typeof COUNTRIES)[number];

export function isCountry(v: unknown): v is Country {
  return typeof v === 'string' && (COUNTRIES as readonly string[]).includes(v);
}

export type TemperatureUnit = 'c' | 'f';

const CURRENCY: Record<Country, string> = {
  GB: 'GBP',
  IE: 'EUR',
  US: 'USD',
  CA: 'CAD',
  AU: 'AUD',
  NZ: 'NZD',
};

export const currencyOfCountry = (country: Country): string => CURRENCY[country];

// Only the United States reads Fahrenheit.
export const temperatureUnitOf = (country: Country | null | undefined): TemperatureUnit =>
  country === 'US' ? 'f' : 'c';

// The zones each country's devices report (IANA names, aliases included). Australia is every
// `Australia/` zone.
const ZONES: Record<Exclude<Country, 'AU'>, readonly string[]> = {
  GB: ['Europe/London', 'Europe/Belfast', 'Europe/Guernsey', 'Europe/Jersey', 'Europe/Isle_of_Man'],
  IE: ['Europe/Dublin', 'Eire'],
  US: [
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/Phoenix',
    'America/Anchorage',
    'America/Adak',
    'America/Boise',
    'America/Detroit',
    'America/Juneau',
    'America/Menominee',
    'America/Metlakatla',
    'America/Nome',
    'America/Sitka',
    'America/Yakutat',
    'America/Indianapolis',
    'America/Louisville',
    'Pacific/Honolulu',
    'US/Eastern',
    'US/Central',
    'US/Mountain',
    'US/Pacific',
    'US/Alaska',
    'US/Hawaii',
    'US/Arizona',
  ],
  CA: [
    'America/Toronto',
    'America/Montreal',
    'America/Vancouver',
    'America/Edmonton',
    'America/Winnipeg',
    'America/Halifax',
    'America/St_Johns',
    'America/Regina',
    'America/Moncton',
    'America/Glace_Bay',
    'America/Goose_Bay',
    'America/Whitehorse',
    'America/Dawson',
    'America/Dawson_Creek',
    'America/Fort_Nelson',
    'America/Creston',
    'America/Swift_Current',
    'America/Iqaluit',
    'America/Rankin_Inlet',
    'America/Resolute',
    'America/Cambridge_Bay',
    'America/Inuvik',
    'America/Yellowknife',
    'America/Atikokan',
    'America/Blanc-Sablon',
    'America/Thunder_Bay',
    'America/Nipigon',
    'America/Rainy_River',
    'America/Pangnirtung',
  ],
  NZ: ['Pacific/Auckland', 'Pacific/Chatham', 'NZ'],
};
// US sub-zones ("America/Indiana/Indianapolis", "America/Kentucky/Louisville", …).
const US_PREFIXES = ['America/Indiana/', 'America/Kentucky/', 'America/North_Dakota/'];

export function countryOfTimeZone(zone: string | null | undefined): Country | null {
  if (!zone) return null;
  if (zone.startsWith('Australia/')) return 'AU';
  if (US_PREFIXES.some((p) => zone.startsWith(p))) return 'US';
  for (const [country, zones] of Object.entries(ZONES)) {
    if (zones.includes(zone)) return country as Country;
  }
  return null;
}

// Her App Store account's country (StoreKit's storefront: ISO 3166 alpha-3, "USA") as one of
// Robes' countries, or null for any other store. The iPhone sends it so her country is set from
// the store she downloaded Robes from; it is kept only while she has none (`me.update`).
const STOREFRONTS: Record<string, Country> = {
  GBR: 'GB',
  IRL: 'IE',
  USA: 'US',
  CAN: 'CA',
  AUS: 'AU',
  NZL: 'NZ',
};
export const countryOfStorefront = (code: string | null | undefined): Country | null =>
  STOREFRONTS[(code ?? '').toUpperCase()] ?? null;

// Her country as Robes reads it: the one she picked, else her timezone's.
export function countryOf(p: {
  country?: string | null;
  timezone?: string | null;
}): Country | null {
  return isCountry(p.country) ? p.country : countryOfTimeZone(p.timezone);
}

// Her currency as Robes reads it. Picking a country stores its currency, so the stored one stands
// once she has; before then the stored one is the house default (nothing else writes it), and her
// timezone's country decides.
export function currencyOf(p: {
  country?: string | null;
  timezone?: string | null;
  currency?: string | null;
}): string {
  if (isCountry(p.country)) return p.currency ?? CURRENCY[p.country];
  const guessed = countryOfTimeZone(p.timezone);
  return guessed ? CURRENCY[guessed] : (p.currency ?? 'EUR');
}

const toF = (c: number): number => Math.round((c * 9) / 5 + 32);

// A temperature Robes wrote in Celsius ("9–14°C", "12°C") read in her unit ("48–57°F"). Every
// reading is stored and sent to styling in Celsius; only what she reads is converted.
export function temperatureIn(text: string, unit: TemperatureUnit): string {
  if (unit === 'c') return text;
  return text.replace(
    /(-?\d+(?:\.\d+)?)(?:\s*[–-]\s*(-?\d+(?:\.\d+)?))?\s*°C/g,
    (_, a: string, b: string | undefined) =>
      b === undefined ? `${toF(Number(a))}°F` : `${toF(Number(a))}–${toF(Number(b))}°F`,
  );
}
