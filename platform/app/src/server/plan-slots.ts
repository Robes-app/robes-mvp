import { APP_VERSION_HEADER } from '@robes/api';
import { compareVersions, MORNING_APP_VERSION } from '@robes/contracts';

// Morning reaches phones in MORNING_APP_VERSION (PRD "Time of day on Home", 15 Dec 2026). Below
// it a phone knows only Day and Evening: before 0.9.0 an unknown slot fails the whole response,
// and from 0.9.0 the look drops off the day, so older builds read Morning as Day. The web and any
// request without the header are current. The compat test knows this (SERVED_FROM).
export { MORNING_APP_VERSION };

export function knowsMorning(req: Request): boolean {
  const version = req.headers.get(APP_VERSION_HEADER);
  return !version || compareVersions(version, MORNING_APP_VERSION) >= 0;
}

// A plan response for this client: every plan entry in it (an object with a slot and a look) keeps
// its slot, except Morning, which an older build reads as Day. Nothing stored changes.
export function forSlotClient<T>(body: T, req: Request): T {
  return knowsMorning(req) ? body : (asDay(body) as T);
}

function asDay(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(asDay);
  if (value === null || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = asDay(v);
  if (out.slot === 'morning' && 'look' in out) out.slot = 'day';
  return out;
}
