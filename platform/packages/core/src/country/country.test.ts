import { describe, expect, it } from 'vitest';
import {
  countryOf,
  countryOfStorefront,
  countryOfTimeZone,
  currencyOf,
  isCountry,
  temperatureIn,
  temperatureUnitOf,
} from './index';

describe('countryOfTimeZone', () => {
  it('reads the launch countries from their zones', () => {
    expect(countryOfTimeZone('America/New_York')).toBe('US');
    expect(countryOfTimeZone('America/Indiana/Indianapolis')).toBe('US');
    expect(countryOfTimeZone('Pacific/Honolulu')).toBe('US');
    expect(countryOfTimeZone('America/Toronto')).toBe('CA');
    expect(countryOfTimeZone('Australia/Sydney')).toBe('AU');
    expect(countryOfTimeZone('Pacific/Auckland')).toBe('NZ');
    expect(countryOfTimeZone('Europe/London')).toBe('GB');
    expect(countryOfTimeZone('Europe/Dublin')).toBe('IE');
  });

  it('leaves any other zone unknown', () => {
    expect(countryOfTimeZone('America/Costa_Rica')).toBeNull();
    expect(countryOfTimeZone('Europe/Paris')).toBeNull();
    expect(countryOfTimeZone('')).toBeNull();
    expect(countryOfTimeZone(null)).toBeNull();
  });
});

describe('countryOfStorefront', () => {
  it('reads her App Store country, and nothing for any other store', () => {
    expect(countryOfStorefront('USA')).toBe('US');
    expect(countryOfStorefront('gbr')).toBe('GB');
    expect(countryOfStorefront('NZL')).toBe('NZ');
    expect(countryOfStorefront('CRI')).toBeNull();
    expect(countryOfStorefront(null)).toBeNull();
  });
});

describe('countryOf', () => {
  it('takes her pick over her timezone', () => {
    expect(countryOf({ country: 'GB', timezone: 'America/New_York' })).toBe('GB');
    expect(countryOf({ country: null, timezone: 'America/New_York' })).toBe('US');
    expect(countryOf({ country: 'FR', timezone: 'Europe/Paris' })).toBeNull();
  });
});

describe('currencyOf', () => {
  it('follows her timezone until she picks a country', () => {
    expect(currencyOf({ country: null, timezone: 'Australia/Perth', currency: 'EUR' })).toBe('AUD');
    expect(currencyOf({ country: null, timezone: 'Europe/Paris', currency: 'EUR' })).toBe('EUR');
  });

  it('keeps the stored currency once she has picked a country', () => {
    expect(currencyOf({ country: 'US', timezone: 'Europe/London', currency: 'USD' })).toBe('USD');
    expect(currencyOf({ country: 'NZ', timezone: null, currency: null })).toBe('NZD');
  });
});

describe('temperatures', () => {
  it('reads Fahrenheit only in the United States', () => {
    expect(temperatureUnitOf('US')).toBe('f');
    expect(temperatureUnitOf('CA')).toBe('c');
    expect(temperatureUnitOf(null)).toBe('c');
  });

  it('converts ranges and single readings, leaving Celsius alone', () => {
    expect(temperatureIn('9–14°C', 'f')).toBe('48–57°F');
    expect(temperatureIn('-3–2°C', 'f')).toBe('27–36°F');
    expect(temperatureIn('21°C', 'f')).toBe('70°F');
    expect(temperatureIn('Dublin · 9–14°C · Light rain', 'f')).toBe(
      'Dublin · 48–57°F · Light rain',
    );
    expect(temperatureIn('9–14°C', 'c')).toBe('9–14°C');
  });
});

it('knows its countries', () => {
  expect(isCountry('AU')).toBe(true);
  expect(isCountry('ZA')).toBe(false);
});
