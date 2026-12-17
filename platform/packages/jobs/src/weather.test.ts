import { describe, expect, it, vi } from 'vitest';
import {
  createDestinationWeather,
  createLiveWeather,
  createPlaceSearch,
  createRangeWeather,
  createWeather,
  LIVE_TTL_MS,
  parseCurrent,
  parseForecast,
  parseGeocode,
  parseRangeDays,
  placeIsWide,
  RANGE_TTL_MS,
} from './weather';

const geo = { results: [{ name: 'Dublin', latitude: 53.35, longitude: -6.26 }] };
const forecast = {
  daily: { temperature_2m_max: [16.6], temperature_2m_min: [10.8], weather_code: [61] },
};
const place = { city: 'Dublin', lat: null, lon: null, date: '2026-09-24', month: 'September' };

describe('weather', () => {
  it('parses Open-Meteo fixtures', () => {
    expect(parseGeocode(geo)).toEqual({ lat: 53.35, lon: -6.26, name: 'Dublin' });
    expect(parseGeocode({ results: [] })).toBeNull();
    expect(parseForecast(forecast)).toEqual({
      tempRange: '11–17°C',
      condition: 'light rain',
      code: 61,
    });
    expect(parseForecast({})).toBeNull();
    expect(parseCurrent({ current: { temperature_2m: 12.6, weather_code: 3 } })).toEqual({
      nowC: 13,
      code: 3,
    });
    expect(parseCurrent({ current: { temperature_2m: 12.4 } })).toEqual({ nowC: 12, code: null });
    expect(parseCurrent({ current: {} })).toBeNull();
    expect(parseCurrent(null)).toBeNull();
  });

  it('geocodes her city, caches per day, and never throws', async () => {
    const fetchFn = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes('geocoding') ? geo : forecast),
    }));
    const weatherFor = createWeather(fetchFn);
    expect(await weatherFor(place)).toEqual({
      city: 'Dublin',
      month: 'September',
      tempRange: '11–17°C',
      condition: 'light rain',
      code: 61,
    });
    await weatherFor(place);
    expect(fetchFn).toHaveBeenCalledTimes(2);

    const down = createWeather(async () => {
      throw new Error('offline');
    });
    expect(await down(place)).toBeNull();
    expect(await down({ ...place, city: null })).toBeNull();
  });

  it('uses stored coordinates without geocoding', async () => {
    const fetchFn = vi.fn(async (_url: string) => ({ ok: true, json: async () => forecast }));
    await createWeather(fetchFn)({ ...place, lat: 53.3, lon: -6.2 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(String(fetchFn.mock.calls[0]?.[0])).toContain('api.open-meteo.com');
  });
});

describe('live weather', () => {
  const current = { current: { temperature_2m: 12.7, weather_code: 3 } };
  const fake = () =>
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes('geocoding') ? geo : current),
    }));

  it('reads the temperature and conditions now, and holds them fifteen minutes', async () => {
    const fetchFn = fake();
    let now = 1_800_000_000_000;
    const liveFor = createLiveWeather(fetchFn, () => now);
    const dublin = { city: 'Dublin', lat: null, lon: null };
    expect(await liveFor(dublin)).toEqual({ nowC: 13, code: 3 });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    const asked = String(fetchFn.mock.calls[1]?.[0]);
    expect(asked).toContain('current=temperature_2m,weather_code');
    expect(asked).not.toContain('daily=');

    now += LIVE_TTL_MS - 1;
    await liveFor(dublin);
    expect(fetchFn).toHaveBeenCalledTimes(2);

    // Stale: read again, but her city's coordinates are kept.
    now += 2;
    await liveFor(dublin);
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(String(fetchFn.mock.calls[2]?.[0])).toContain('api.open-meteo.com/v1/forecast');
  });

  it('uses stored coordinates, needs a place, and never throws', async () => {
    const fetchFn = fake();
    const liveFor = createLiveWeather(fetchFn);
    await liveFor({ city: null, lat: 53.3, lon: -6.2 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(await liveFor({ city: null, lat: null, lon: null })).toBeNull();
    const down = createLiveWeather(async () => {
      throw new Error('offline');
    });
    expect(await down({ city: 'Dublin', lat: null, lon: null })).toBeNull();
  });
});

describe('trip weather', () => {
  const geoLisbon = {
    results: [{ name: 'Lisbon', country: 'Portugal', latitude: 38.7, longitude: -9.1 }],
  };
  const range = {
    daily: {
      temperature_2m_max: [24.2, 26.8, 25.1],
      temperature_2m_min: [15.1, 16.4, 14.6],
      weather_code: [0, 1, 0],
    },
  };
  const trip = { destination: 'Lisbon', dateFrom: '2026-10-02', dateTo: '2026-10-04' };

  it('parses a window into a range and the dominant condition', async () => {
    const { parseRange } = await import('./weather');
    expect(parseRange(range)).toEqual({
      minC: 15,
      maxC: 27,
      tempRange: '15–27°C',
      condition: 'clear',
    });
    expect(parseRange({ daily: {} })).toBeNull();
  });

  it('uses the live forecast inside 16 days, last year’s dates beyond it', async () => {
    const { createTripWeather } = await import('./weather');
    const fetchFn = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes('geocoding') ? geoLisbon : range),
    }));
    const soon = await createTripWeather(fetchFn)({
      ...trip,
      now: new Date('2026-09-24T00:00:00Z'),
    });
    expect(soon).toMatchObject({
      city: 'Lisbon',
      country: 'Portugal',
      tempRange: '15–27°C',
      seasonal: false,
    });
    expect(String(fetchFn.mock.calls[1]?.[0])).toContain('api.open-meteo.com/v1/forecast');

    fetchFn.mockClear();
    const later = await createTripWeather(fetchFn)({
      ...trip,
      now: new Date('2026-06-01T00:00:00Z'),
    });
    expect(later?.seasonal).toBe(true);
    expect(String(fetchFn.mock.calls[1]?.[0])).toContain('archive-api.open-meteo.com');
    expect(String(fetchFn.mock.calls[1]?.[0])).toContain('start_date=2025-10-02');
  });

  it('falls back to the other source, keeps the place when both fail, and never throws', async () => {
    const { createTripWeather } = await import('./weather');
    const partial = await createTripWeather(async (url: string) => ({
      ok: !url.includes('open-meteo.com/v1/forecast') && !url.includes('archive'),
      json: async () => geoLisbon,
    }))({ ...trip, now: new Date('2026-09-24T00:00:00Z') });
    expect(partial).toMatchObject({ city: 'Lisbon', tempRange: null });
    const down = await createTripWeather(async () => {
      throw new Error('offline');
    })(trip);
    expect(down).toBeNull();
  });
});

describe('reverse geocoding', () => {
  it('names the city (else town, village, county), identifies itself, and caches', async () => {
    const { createReverseGeocode, parseReverse, GEOCODER_USER_AGENT } = await import('./weather');
    expect(parseReverse({ address: { town: 'Bray', county: 'Wicklow' } })).toBe('Bray');
    expect(parseReverse({ address: { county: 'Wicklow' } })).toBe('Wicklow');
    expect(parseReverse({ error: 'Unable to geocode' })).toBeNull();
    const fetchFn = vi.fn(async (_url: string, _init: { headers: Record<string, string> }) => ({
      ok: true,
      json: async () => ({ address: { city: 'Dublin' } }),
    }));
    const cityAt = createReverseGeocode({ url: 'http://fake/reverse', fetchFn });
    expect(await cityAt(53.35, -6.26)).toBe('Dublin');
    expect(await cityAt(53.35, -6.26)).toBe('Dublin');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe(
      'http://fake/reverse?format=json&zoom=10&addressdetails=1&accept-language=en&lat=53.35&lon=-6.26',
    );
    expect(init?.headers['user-agent']).toBe(GEOCODER_USER_AGENT);
  });

  it('is null on any failure', async () => {
    const { createReverseGeocode } = await import('./weather');
    const down = createReverseGeocode({
      fetchFn: async () => {
        throw new Error('offline');
      },
    });
    expect(await down(1, 2)).toBeNull();
    const bad = createReverseGeocode({
      fetchFn: async () => ({ ok: false, json: async () => ({}) }),
    });
    expect(await bad(1, 2)).toBeNull();
  });
});

describe('weather for a window (the diary home)', () => {
  const range = {
    daily: {
      time: ['2026-11-01', '2026-11-02', '2026-11-03'],
      temperature_2m_max: [12.4, 11.2, 'x'],
      temperature_2m_min: [8.6, 7.1, 5],
      weather_code: [3, 61, 0],
    },
  };

  it('reads each day by date and skips a day without numbers', () => {
    const days = parseRangeDays(range);
    expect([...days.keys()]).toEqual(['2026-11-01', '2026-11-02']);
    expect(days.get('2026-11-02')).toEqual({
      tempRange: '7–11°C',
      condition: 'light rain',
      code: 61,
    });
    expect(parseRangeDays({})).toEqual(new Map());
  });

  it('asks once per place and window, for a quarter of an hour, and never throws', async () => {
    let now = 0;
    const fetchFn = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes('geocoding') ? geo : range),
    }));
    const rangeFor = createRangeWeather(fetchFn, () => now);
    const dublin = { city: 'Dublin', lat: 53.35, lon: -6.26, from: '2026-11-01', to: '2026-11-03' };
    expect((await rangeFor(dublin)).size).toBe(2);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]?.[0]).toContain('start_date=2026-11-01&end_date=2026-11-03');
    await rangeFor(dublin);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    now = RANGE_TTL_MS + 1;
    await rangeFor(dublin);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    // A city with no coordinates is geocoded first; nowhere at all is an empty window.
    await rangeFor({ ...dublin, lat: null, lon: null });
    expect(fetchFn).toHaveBeenCalledTimes(4);
    expect((await rangeFor({ ...dublin, city: null, lat: null, lon: null })).size).toBe(0);
    const failing = createRangeWeather(async () => {
      throw new Error('down');
    });
    expect((await failing(dublin)).size).toBe(0);
  });
});

describe('the place picker', () => {
  const hits = {
    results: [
      {
        name: 'Paris',
        country: 'France',
        latitude: 48.8566,
        longitude: 2.3522,
        feature_code: 'PPLC',
        population: 2_000_000,
      },
      {
        name: 'Paris',
        country: 'United States',
        latitude: 33.66,
        longitude: -95.55,
        feature_code: 'PPL',
        population: 24_000,
      },
      {
        name: 'Paris Hill',
        country: 'United States',
        latitude: 44.2,
        longitude: -70.5,
        feature_code: 'PPL',
        population: 300,
      },
    ],
  };

  it('finds real places of some size, rounded, and caches the query', async () => {
    const fetchFn = vi.fn(async (_url: string) => ({ ok: true, json: async () => hits }));
    const placesFor = createPlaceSearch(fetchFn);
    expect(await placesFor('the Paris')).toEqual([
      { city: 'Paris', country: 'France', lat: 48.86, lon: 2.35, wide: false },
      { city: 'Paris', country: 'United States', lat: 33.66, lon: -95.55, wide: false },
    ]);
    expect(fetchFn.mock.calls[0]?.[0]).toContain('name=Paris&count=10');
    await placesFor('paris');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(await placesFor('   ')).toEqual([]);
    const failing = createPlaceSearch(async () => {
      throw new Error('down');
    });
    expect(await failing('Paris')).toEqual([]);
  });

  // A tester picked Costa Rica on 9 Dec 2026: its centre point read 14–23°C in December, so Robes
  // put her in wool for a sunset dinner by the water.
  const costaRica = {
    results: [
      {
        name: 'Costa Rica',
        country: 'Costa Rica',
        latitude: 10.0,
        longitude: -84.0,
        feature_code: 'PCLI',
        population: 5_000_000,
      },
      {
        name: 'Costa Rica',
        country: 'Mexico',
        latitude: 24.59,
        longitude: -107.39,
        feature_code: 'PPL',
        population: 20_000,
      },
    ],
  };

  it('marks a country too wide for one forecast, and finds it again from the chip', async () => {
    const fetchFn = vi.fn(async (_url: string) => ({ ok: true, json: async () => costaRica }));
    const placesFor = createPlaceSearch(fetchFn);
    expect(await placesFor('Costa Rica')).toEqual([
      { city: 'Costa Rica', country: 'Costa Rica', lat: 10, lon: -84, wide: true },
      { city: 'Costa Rica', country: 'Mexico', lat: 24.59, lon: -107.39, wide: false },
    ]);
    expect(await placeIsWide(placesFor, { city: 'Costa Rica', lat: 10, lon: -84 })).toBe(true);
    expect(await placeIsWide(placesFor, { city: 'Costa Rica', lat: 24.59, lon: -107.39 })).toBe(
      false,
    );
    expect(await placeIsWide(placesFor, { city: 'Costa Rica', lat: 1, lon: 1 })).toBe(false);
  });
});

describe('a place she names', () => {
  it('names a country with no reading, so Robes dresses for its climate', async () => {
    const fetchFn = vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.includes('geocoding')
          ? {
              results: [
                {
                  name: 'Costa Rica',
                  country: 'Costa Rica',
                  latitude: 10,
                  longitude: -84,
                  feature_code: 'PCLI',
                  population: 5_000_000,
                },
              ],
            }
          : forecast,
    }));
    const destination = createDestinationWeather(fetchFn);
    expect(
      await destination({
        name: 'Costa Rica',
        date: '2026-12-09',
        home: { city: 'Dublin', lat: 53.35, lon: -6.26 },
        now: new Date('2026-12-09T12:00:00Z'),
      }),
    ).toEqual({
      place: 'Costa Rica, Costa Rica',
      tempRange: null,
      condition: null,
      seasonal: false,
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('still reads a city’s forecast', async () => {
    const fetchFn = vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.includes('geocoding')
          ? {
              results: [
                {
                  name: 'Lisbon',
                  country: 'Portugal',
                  latitude: 38.72,
                  longitude: -9.14,
                  feature_code: 'PPLC',
                  population: 500_000,
                },
              ],
            }
          : forecast,
    }));
    const destination = createDestinationWeather(fetchFn);
    const there = await destination({
      name: 'Lisbon',
      date: '2026-12-09',
      home: { city: 'Dublin', lat: 53.35, lon: -6.26 },
      now: new Date('2026-12-09T12:00:00Z'),
    });
    expect(there).toMatchObject({ place: 'Lisbon, Portugal', tempRange: '11–17°C' });
  });
});
