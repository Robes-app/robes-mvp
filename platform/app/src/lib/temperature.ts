'use client';

import { useApi } from '@robes/api-client/react';
import { type TemperatureUnit, temperatureUnitOf } from '@robes/core/country';

// Her temperature unit: °F in the United States, °C everywhere else (home country, 14 Dec 2026).
// What she reads only; every reading is stored and styled in °C. Native twin:
// mobile/src/lib/temperature.ts.
export function useTemperatureUnit(): TemperatureUnit {
  return temperatureUnitOf(useApi('me.get').data?.country);
}
