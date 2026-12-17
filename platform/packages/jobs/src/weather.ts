import type { Weather } from '@robes/ai/prompts/daily';
import {
  acceptableHit,
  type GeoHit,
  geocodeQuery,
  pickDestination,
  wideHit,
} from '@robes/core/landscape';
import { weatherCondition } from '@robes/core/weather';

// Today's weather for the daily prompt (Open-Meteo, no key). Fixed hosts only; every failure is
// null so the job never waits on weather.
const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const TIMEOUT_MS = 3_000;

export function parseGeocode(json: unknown): { lat: number; lon: number; name: string } | null {
  const r = (json as { results?: { latitude?: unknown; longitude?: unknown; name?: unknown }[] })
    ?.results?.[0];
  if (!r || typeof r.latitude !== 'number' || typeof r.longitude !== 'number') return null;
  return { lat: r.latitude, lon: r.longitude, name: typeof r.name === 'string' ? r.name : '' };
}

export function parseForecast(
  json: unknown,
): { tempRange: string; condition: string; code: number | null } | null {
  const d = (json as { daily?: Record<string, unknown[]> })?.daily;
  const max = d?.temperature_2m_max?.[0];
  const min = d?.temperature_2m_min?.[0];
  const code = d?.weather_code?.[0];
  if (typeof max !== 'number' || typeof min !== 'number') return null;
  return {
    tempRange: `${Math.round(min)}–${Math.round(max)}°C`,
    condition: typeof code === 'number' ? weatherCondition(code) : '',
    code: typeof code === 'number' ? code : null,
  };
}

type Fetch = (
  url: string,
  init: { signal: AbortSignal },
) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

// The day's reading and its WMO code (the weather line's icon for a day ahead).
export type DayWeather = Weather & { code: number | null };

export function createWeather(fetchFn: Fetch = fetch as unknown as Fetch) {
  const cache = new Map<string, DayWeather | null>();
  const get = async (url: string) => {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error('weather request failed');
    return res.json();
  };
  return async function weatherFor(place: {
    city: string | null;
    lat: number | null;
    lon: number | null;
    date: string;
    month: string;
  }): Promise<DayWeather | null> {
    if (!place.city && (place.lat === null || place.lon === null)) return null;
    const key = `${place.lat ?? ''},${place.lon ?? ''},${place.city ?? ''}|${place.date}`;
    if (cache.has(key)) return cache.get(key) ?? null;
    let result: DayWeather | null = null;
    try {
      let coords =
        place.lat !== null && place.lon !== null ? { lat: place.lat, lon: place.lon } : null;
      if (!coords && place.city) {
        const geo = parseGeocode(
          await get(`${GEOCODE}?name=${encodeURIComponent(place.city)}&count=1`),
        );
        coords = geo;
      }
      if (coords) {
        const f = parseForecast(
          await get(
            `${FORECAST}?latitude=${coords.lat}&longitude=${coords.lon}&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&start_date=${place.date}&end_date=${place.date}`,
          ),
        );
        if (f) result = { city: place.city, month: place.month, ...f };
      }
    } catch {
      result = null;
    }
    if (cache.size > 500) cache.clear();
    cache.set(key, result);
    return result;
  };
}
export type WeatherFor = ReturnType<typeof createWeather>;

export interface LiveWeather {
  nowC: number;
  code: number | null;
}

export function parseCurrent(json: unknown): LiveWeather | null {
  const c = (json as { current?: Record<string, unknown> })?.current;
  const temp = c?.temperature_2m;
  const code = c?.weather_code;
  if (typeof temp !== 'number' || !Number.isFinite(temp)) return null;
  return { nowC: Math.round(temp), code: typeof code === 'number' ? code : null };
}

// Today's live reading for the weather line (beta's current=temperature_2m,weather_code): the
// temperature and conditions now. Bounded per-instance caches like createWeather's, but a reading
// lives LIVE_TTL_MS so the line is never a day stale; a city's coordinates are kept (they don't move).
export const LIVE_TTL_MS = 15 * 60 * 1000;

export function createLiveWeather(
  fetchFn: Fetch = fetch as unknown as Fetch,
  clock: () => number = Date.now,
) {
  const cache = new Map<string, { at: number; value: LiveWeather | null }>();
  const coords = new Map<string, { lat: number; lon: number } | null>();
  const keep = <V>(m: Map<string, V>, k: string, v: V) => {
    if (m.size > 500) m.clear();
    m.set(k, v);
  };
  const get = async (url: string) => {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error('weather request failed');
    return res.json();
  };
  return async function liveFor(place: {
    city: string | null;
    lat: number | null;
    lon: number | null;
  }): Promise<LiveWeather | null> {
    if (!place.city && (place.lat === null || place.lon === null)) return null;
    const key = `${place.lat ?? ''},${place.lon ?? ''},${place.city ?? ''}`;
    const now = clock();
    const hit = cache.get(key);
    if (hit && now - hit.at < LIVE_TTL_MS) return hit.value;
    let value: LiveWeather | null = null;
    try {
      let at = place.lat !== null && place.lon !== null ? { lat: place.lat, lon: place.lon } : null;
      if (!at && place.city) {
        const name = place.city.toLowerCase();
        if (coords.has(name)) at = coords.get(name) ?? null;
        else {
          const geo = parseGeocode(
            await get(`${GEOCODE}?name=${encodeURIComponent(place.city)}&count=1`),
          );
          at = geo && { lat: geo.lat, lon: geo.lon };
          keep(coords, name, at);
        }
      }
      if (at) {
        value = parseCurrent(
          await get(
            `${FORECAST}?latitude=${at.lat}&longitude=${at.lon}&current=temperature_2m,weather_code&timezone=auto`,
          ),
        );
      }
    } catch {
      value = null;
    }
    keep(cache, key, { at: now, value });
    return value;
  };
}
export type LiveWeatherFor = ReturnType<typeof createLiveWeather>;

export interface DayForecast {
  city: string | null;
  tempRange: string;
  condition: string;
  tmax: number;
  code: number | null;
}

// One day's forecast (a dated ask, legacy __rbWxForDate): null past the forecast's reach or on
// any failure, so the looks are styled for the season instead.
export function createDayForecast(fetchFn: Fetch = fetch as unknown as Fetch) {
  const get = async (url: string) => {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error('weather request failed');
    return res.json();
  };
  return async function forecastFor(place: {
    city: string | null;
    lat: number | null;
    lon: number | null;
    date: string;
  }): Promise<DayForecast | null> {
    try {
      let coords =
        place.lat !== null && place.lon !== null ? { lat: place.lat, lon: place.lon } : null;
      if (!coords && place.city) {
        coords = parseGeocode(
          await get(`${GEOCODE}?name=${encodeURIComponent(place.city)}&count=1`),
        );
      }
      if (!coords) return null;
      const json = await get(
        `${FORECAST}?latitude=${coords.lat}&longitude=${coords.lon}&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&start_date=${place.date}&end_date=${place.date}`,
      );
      const f = parseForecast(json);
      const d = (json as { daily?: Record<string, unknown[]> })?.daily;
      const max = d?.temperature_2m_max?.[0];
      if (!f || typeof max !== 'number') return null;
      return { city: place.city, ...f, tmax: Math.round(max) };
    } catch {
      return null;
    }
  };
}
export type DayForecastFor = ReturnType<typeof createDayForecast>;

// A window of daily readings by date (the diary home, plan 2026-11-02): one Open-Meteo call for the
// whole range, which may start in the past (the forecast API carries recent days).
export interface RangeDay {
  tempRange: string;
  condition: string;
  code: number | null;
}
export function parseRangeDays(json: unknown): Map<string, RangeDay> {
  const d = (json as { daily?: Record<string, unknown[]> })?.daily;
  const out = new Map<string, RangeDay>();
  const dates = d?.time ?? [];
  dates.forEach((date, i) => {
    const max = d?.temperature_2m_max?.[i];
    const min = d?.temperature_2m_min?.[i];
    const code = d?.weather_code?.[i];
    if (typeof date !== 'string' || typeof max !== 'number' || typeof min !== 'number') return;
    out.set(date, {
      tempRange: `${Math.round(min)}–${Math.round(max)}°C`,
      condition: typeof code === 'number' ? weatherCondition(code) : '',
      code: typeof code === 'number' ? code : null,
    });
  });
  return out;
}

export const RANGE_TTL_MS = 15 * 60 * 1000;

export function createRangeWeather(
  fetchFn: Fetch = fetch as unknown as Fetch,
  clock: () => number = Date.now,
) {
  const cache = new Map<string, { at: number; value: Map<string, RangeDay> }>();
  const get = async (url: string) => {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error('weather request failed');
    return res.json();
  };
  return async function rangeFor(place: {
    city: string | null;
    lat: number | null;
    lon: number | null;
    from: string;
    to: string;
  }): Promise<Map<string, RangeDay>> {
    if (!place.city && (place.lat === null || place.lon === null)) return new Map();
    const key = `${place.lat ?? ''},${place.lon ?? ''},${place.city ?? ''}|${place.from}|${place.to}`;
    const now = clock();
    const hit = cache.get(key);
    if (hit && now - hit.at < RANGE_TTL_MS) return hit.value;
    let value = new Map<string, RangeDay>();
    try {
      let coords =
        place.lat !== null && place.lon !== null ? { lat: place.lat, lon: place.lon } : null;
      if (!coords && place.city) {
        coords = parseGeocode(
          await get(`${GEOCODE}?name=${encodeURIComponent(place.city)}&count=1`),
        );
      }
      if (coords) {
        value = parseRangeDays(
          await get(
            `${FORECAST}?latitude=${coords.lat}&longitude=${coords.lon}&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&start_date=${place.from}&end_date=${place.to}`,
          ),
        );
      }
    } catch {
      value = new Map();
    }
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: now, value });
    return value;
  };
}
export type RangeWeatherFor = ReturnType<typeof createRangeWeather>;

// The place picker's search (design 3k): cities by name from Open-Meteo's geocoder, real places of
// some size only, as her words would be read. Bounded cache per query; never throws.
export interface PlaceFound {
  city: string;
  country: string | null;
  lat: number;
  lon: number;
  // A country, state or region: no one forecast speaks for it (`wideHit`).
  wide: boolean;
}
export const PLACE_HITS = 8;

export function createPlaceSearch(fetchFn: Fetch = fetch as unknown as Fetch) {
  const cache = new Map<string, PlaceFound[]>();
  return async function placesFor(q: string): Promise<PlaceFound[]> {
    const query = geocodeQuery(q);
    if (!query) return [];
    const key = query.toLowerCase();
    const hit = cache.get(key);
    if (hit) return hit;
    let found: PlaceFound[] = [];
    try {
      const res = await fetchFn(
        `${GEOCODE}?name=${encodeURIComponent(query)}&count=10&language=en`,
        { signal: AbortSignal.timeout(TIMEOUT_MS) },
      );
      if (res.ok) {
        found = parseGeoHits(await res.json())
          .filter((h) => acceptableHit(h))
          .slice(0, PLACE_HITS)
          .map((h) => ({
            city: h.name,
            country: h.country || null,
            lat: Math.round(h.lat * 100) / 100,
            lon: Math.round(h.lon * 100) / 100,
            wide: wideHit(h),
          }));
      }
    } catch {
      found = [];
    }
    if (cache.size > 500) cache.clear();
    cache.set(key, found);
    return found;
  };
}
export type PlacesFor = ReturnType<typeof createPlaceSearch>;

// Whether a place she picked from the search is too wide for one forecast. The chip sends only the
// name and the point, as every app build has, so the point is matched against the search again
// (cached); a place the search no longer returns is read as a point, as before.
export async function placeIsWide(
  placesFor: PlacesFor,
  p: { city: string; lat: number; lon: number },
): Promise<boolean> {
  const near = (a: number, b: number) => Math.abs(a - b) < 0.006;
  const hits = await placesFor(p.city);
  return hits.some((h) => h.wide && near(h.lat, p.lat) && near(h.lon, p.lon));
}

const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';

// A window of daily readings → min/max and the most frequent condition (legacy fetchTripWeather).
export function parseRange(json: unknown): {
  minC: number;
  maxC: number;
  tempRange: string;
  condition: string;
} | null {
  const d = (json as { daily?: Record<string, unknown[]> })?.daily;
  const nums = (xs: unknown[] | undefined) =>
    (xs ?? []).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  const maxes = nums(d?.temperature_2m_max);
  const mins = nums(d?.temperature_2m_min);
  if (!maxes.length || !mins.length) return null;
  const counts = new Map<number, number>();
  for (const c of nums(d?.weather_code)) counts.set(c, (counts.get(c) ?? 0) + 1);
  const dominant = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const minC = Math.round(Math.min(...mins));
  const maxC = Math.round(Math.max(...maxes));
  return {
    minC,
    maxC,
    tempRange: `${minC}–${maxC}°C`,
    condition: dominant === undefined ? '' : weatherCondition(dominant),
  };
}

const shiftYear = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
};

export interface TripWeatherResult {
  city: string;
  country: string;
  minC: number | null;
  maxC: number | null;
  tempRange: string | null;
  condition: string | null;
  // True when read from last year's same dates rather than a live forecast.
  seasonal: boolean;
}

// Trip weather: the live forecast when the trip starts within Open-Meteo's 16-day horizon, else last
// year's same dates as a seasonal read; each falls back to the other. Never throws.
export function createTripWeather(fetchFn: Fetch = fetch as unknown as Fetch) {
  const cache = new Map<string, TripWeatherResult | null>();
  const get = async (url: string) => {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS * 2) });
    if (!res.ok) throw new Error('weather request failed');
    return res.json();
  };
  return async function tripWeather(trip: {
    destination: string;
    dateFrom: string;
    dateTo: string;
    now?: Date;
  }): Promise<TripWeatherResult | null> {
    const key = `${trip.destination.toLowerCase()}|${trip.dateFrom}|${trip.dateTo}`;
    if (cache.has(key)) return cache.get(key) ?? null;
    let result: TripWeatherResult | null = null;
    try {
      const geoJson = (await get(
        `${GEOCODE}?name=${encodeURIComponent(trip.destination)}&count=1&language=en`,
      )) as { results?: { country?: unknown }[] };
      const geo = parseGeocode(geoJson);
      if (geo) {
        const country = geoJson.results?.[0]?.country;
        const base = {
          city: geo.name || trip.destination,
          country: typeof country === 'string' ? country : '',
          minC: null,
          maxC: null,
          tempRange: null,
          condition: null,
          seasonal: false,
        };
        const daily = 'temperature_2m_max,temperature_2m_min,weather_code';
        const live = `${FORECAST}?latitude=${geo.lat}&longitude=${geo.lon}&daily=${daily}&start_date=${trip.dateFrom}&end_date=${trip.dateTo}&timezone=auto`;
        const archive = `${ARCHIVE}?latitude=${geo.lat}&longitude=${geo.lon}&daily=${daily}&start_date=${shiftYear(trip.dateFrom)}&end_date=${shiftYear(trip.dateTo)}`;
        const now = trip.now ?? new Date();
        const daysToStart = Math.round(
          (new Date(`${trip.dateFrom}T00:00:00Z`).getTime() - now.getTime()) / 86_400_000,
        );
        const useLive = daysToStart >= -1 && daysToStart <= 16;
        const plan = useLive
          ? [
              { url: live, seasonal: false },
              { url: archive, seasonal: true },
            ]
          : [
              { url: archive, seasonal: true },
              { url: live, seasonal: false },
            ];
        result = base;
        for (const step of plan) {
          let range: ReturnType<typeof parseRange> = null;
          try {
            range = parseRange(await get(step.url));
          } catch {
            range = null;
          }
          if (range) {
            result = { ...base, ...range, seasonal: step.seasonal };
            break;
          }
        }
      }
    } catch {
      result = null;
    }
    if (cache.size > 500) cache.clear();
    cache.set(key, result);
    return result;
  };
}
export type TripWeatherFor = ReturnType<typeof createTripWeather>;

// Reverse geocoding for the device location she allows (her home city's display name). Nominatim's
// usage policy asks for an identifying User-Agent and at most one request a second; coordinates
// arrive rounded to ~1 km and nothing else about her is sent.
const NOMINATIM_REVERSE = 'https://nominatim.openstreetmap.org/reverse';
export const GEOCODER_USER_AGENT = 'Robes/1.0 (https://www.byrobes.com; hello@byrobes.com)';

export function parseReverse(json: unknown): string | null {
  const a = (json as { address?: Record<string, unknown> })?.address;
  for (const key of ['city', 'town', 'village', 'county'] as const) {
    const v = a?.[key];
    if (typeof v === 'string' && v.trim()) return v.trim().slice(0, 120);
  }
  return null;
}

type HeaderFetch = (
  url: string,
  init: { signal: AbortSignal; headers: Record<string, string> },
) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

// The city at a (rounded) point, or null on any failure. `url` replaces Nominatim in dev/e2e only
// (REVERSE_GEOCODE_URL, refused when deployed). Like createWeather, a bounded per-instance cache
// (a place's name doesn't change) keeps repeat visits off Nominatim.
export function createReverseGeocode(opts: { url?: string; fetchFn?: HeaderFetch } = {}) {
  const base = opts.url ?? NOMINATIM_REVERSE;
  const fetchFn = opts.fetchFn ?? (fetch as unknown as HeaderFetch);
  const cache = new Map<string, string>();
  return async function cityAt(lat: number, lon: number): Promise<string | null> {
    const at = `lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;
    const hit = cache.get(at);
    if (hit) return hit;
    try {
      const res = await fetchFn(
        `${base}?format=json&zoom=10&addressdetails=1&accept-language=en&${at}`,
        {
          signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: { 'user-agent': GEOCODER_USER_AGENT, accept: 'application/json' },
        },
      );
      if (!res.ok) return null;
      const city = parseReverse(await res.json());
      if (city) {
        if (cache.size > 500) cache.clear();
        cache.set(at, city);
      }
      return city;
    } catch {
      return null;
    }
  };
}
export type CityAt = ReturnType<typeof createReverseGeocode>;

// A place she names in her ask (Liberty's landscapes, 28 Oct): the geocoder confirms it is a real
// place of some size and not home, then its weather is read for the day — the live forecast inside
// the 16-day horizon, else last year's same date as a typical reading. Never throws; null means
// it is not somewhere else (or not a place at all), and the ask keeps her own weather.
export interface DestinationWeather {
  place: string;
  tempRange: string | null;
  condition: string | null;
  seasonal: boolean;
}

export function parseGeoHits(json: unknown): GeoHit[] {
  const rows = (json as { results?: Record<string, unknown>[] })?.results ?? [];
  return rows.flatMap((r) =>
    typeof r.latitude === 'number' && typeof r.longitude === 'number' && typeof r.name === 'string'
      ? [
          {
            name: r.name,
            country: typeof r.country === 'string' ? r.country : '',
            lat: r.latitude,
            lon: r.longitude,
            featureCode: typeof r.feature_code === 'string' ? r.feature_code : '',
            population: typeof r.population === 'number' ? r.population : null,
          },
        ]
      : [],
  );
}

export function createDestinationWeather(fetchFn: Fetch = fetch as unknown as Fetch) {
  const homes = new Map<string, { lat: number; lon: number } | null>();
  const cache = new Map<string, DestinationWeather | null>();
  const keep = <V>(m: Map<string, V>, k: string, v: V) => {
    if (m.size > 500) m.clear();
    m.set(k, v);
  };
  const get = async (url: string) => {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error('weather request failed');
    return res.json();
  };
  async function homeAt(h: {
    city: string | null;
    lat: number | null;
    lon: number | null;
  }): Promise<{ lat: number; lon: number } | null> {
    if (h.lat !== null && h.lon !== null) return { lat: h.lat, lon: h.lon };
    if (!h.city) return null;
    const name = h.city.toLowerCase();
    if (homes.has(name)) return homes.get(name) ?? null;
    let at: { lat: number; lon: number } | null = null;
    try {
      const geo = parseGeocode(await get(`${GEOCODE}?name=${encodeURIComponent(h.city)}&count=1`));
      at = geo && { lat: geo.lat, lon: geo.lon };
    } catch {
      at = null;
    }
    keep(homes, name, at);
    return at;
  }
  return async function destinationWeather(q: {
    name: string;
    date: string;
    home: { city: string | null; lat: number | null; lon: number | null };
    now?: Date;
  }): Promise<DestinationWeather | null> {
    const wrote = geocodeQuery(q.name);
    if (!wrote) return null;
    const key = `${wrote.toLowerCase()}|${q.date}|${q.home.city ?? ''},${q.home.lat ?? ''},${q.home.lon ?? ''}`;
    if (cache.has(key)) return cache.get(key) ?? null;
    let result: DestinationWeather | null = null;
    try {
      const hits = parseGeoHits(
        await get(`${GEOCODE}?name=${encodeURIComponent(wrote)}&count=5&language=en`),
      );
      const hit = pickDestination(hits, wrote, await homeAt(q.home));
      if (hit) {
        result = {
          place: [hit.name, hit.country].filter(Boolean).join(', '),
          tempRange: null,
          condition: null,
          seasonal: false,
        };
      }
      // A country or region is named with no reading: Robes dresses for its climate then.
      if (hit && result && !wideHit(hit)) {
        const named: DestinationWeather = result;
        const daily = 'temperature_2m_max,temperature_2m_min,weather_code';
        const live = `${FORECAST}?latitude=${hit.lat}&longitude=${hit.lon}&daily=${daily}&start_date=${q.date}&end_date=${q.date}&timezone=auto`;
        const last = shiftYear(q.date);
        const archive = `${ARCHIVE}?latitude=${hit.lat}&longitude=${hit.lon}&daily=${daily}&start_date=${last}&end_date=${last}`;
        const now = q.now ?? new Date();
        const days = Math.round(
          (new Date(`${q.date}T00:00:00Z`).getTime() - now.getTime()) / 86_400_000,
        );
        const plan =
          days >= -1 && days <= 15
            ? [
                { url: live, seasonal: false },
                { url: archive, seasonal: true },
              ]
            : [
                { url: archive, seasonal: true },
                { url: live, seasonal: false },
              ];
        for (const step of plan) {
          let range: ReturnType<typeof parseRange> = null;
          try {
            range = parseRange(await get(step.url));
          } catch {
            range = null;
          }
          if (range) {
            result = {
              ...named,
              tempRange: range.tempRange,
              condition: range.condition || null,
              seasonal: step.seasonal,
            };
            break;
          }
        }
      }
    } catch {
      result = null;
    }
    keep(cache, key, result);
    return result;
  };
}
export type DestinationWeatherFor = ReturnType<typeof createDestinationWeather>;
