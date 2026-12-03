import { APP_VERSION_HEADER, ApiError } from '@robes/api';
import { compareVersions } from '@robes/contracts';
import { styleTypeMax, styleTypesOf } from '@robes/core/style-dna';
import type { UserId } from '@robes/db';
import { repos } from './db';

// Style archetypes v2 reaches phones in this build. Below it a phone knows only today's eight
// names; the web and any build without the header are current.
export const STYLES_V2_APP_VERSION = '0.10.0';

export function knowsStylesV2(req: Request): boolean {
  const version = req.headers.get(APP_VERSION_HEADER);
  return !version || compareVersions(version, STYLES_V2_APP_VERSION) >= 0;
}

// Her picks as stored: mapped into her wearer's set, a repeat kept at its first place, and at
// most her set's cap. A current client past the cap is refused (its UI blocks the tap) unless she
// held more already (a switch of gender) and is not adding; an older build, which allowed more,
// keeps her first picks so its save never fails.
export function storedStyleTypes(
  names: readonly string[],
  presence: string | null | undefined,
  current: boolean,
  held: readonly string[] = [],
): string[] {
  const types = styleTypesOf(names, presence);
  const max = styleTypeMax(presence);
  if (types.length <= max) return types;
  if (!current) return types.slice(0, max);
  if (types.length <= styleTypesOf(held, presence).length) return types;
  throw new ApiError('invalid_input', { details: { reason: 'style_types_full', max } });
}

// Her picks as a client reads them: in her wearer's set, and for an older build in today's names
// (each of hers has exactly one there, so what it sends back maps to where it began).
export function clientStyleTypes(
  names: readonly string[],
  presence: string | null | undefined,
  current: boolean,
): string[] {
  const types = styleTypesOf(names, presence);
  return current ? types : styleTypesOf(types, 'man');
}

// A Style DNA response for this client: an older build reads her types in today's names.
export function forClient<T extends { types: string[]; gender: string }>(dna: T, req: Request): T {
  return knowsStylesV2(req)
    ? dna
    : { ...dna, types: clientStyleTypes(dna.types, dna.gender, false) };
}

// Onboarding's styles are read for the identity she sends with them, else the one on file.
export async function styleContext(
  userId: UserId,
  input: { identity?: string; styles?: readonly string[] },
  req: Request,
): Promise<{ presence: string | null; current: boolean }> {
  const presence =
    input.identity ??
    (input.styles ? ((await repos.profiles.get(userId))?.genderIdentity ?? null) : null);
  return { presence, current: knowsStylesV2(req) };
}
