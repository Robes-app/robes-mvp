import * as analyseV7 from '../wardrobe-analyse/v7';
import * as analyseV8 from '../wardrobe-analyse/v8';
import * as v6 from './v6';

// v7 (a Sydney tester, 13 Dec 2026): wardrobe-analyse v8's SCREENSHOT rule in both steps. A
// Pinterest screenshot's "more like this" thumbnail (a short-sleeve Peter Pan blouse) was read
// in place of the pin's main photo (a broderie top with long balloon sleeves). The first step now
// finds pieces in a screenshot's main photo only; the second reads each piece from it. Everything
// else is v6's.
export * from './v6';
export const VERSION = 7;

export function findRules(): string {
  return `${v6.findRules()}${analyseV8.SCREENSHOT_RULE}`;
}

export function buildFindUser(...args: Parameters<typeof v6.buildFindUser>): string {
  return v6.buildFindUser(...args).replace(v6.findRules(), findRules());
}

export function buildDetailUser(...args: Parameters<typeof v6.buildDetailUser>): string {
  return v6.buildDetailUser(...args).replace(analyseV7.buildUser(), analyseV8.buildUser());
}
