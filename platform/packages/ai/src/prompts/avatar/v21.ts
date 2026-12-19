import type { TwinSpec } from '@robes/core/avatar';
import * as v20 from './v20';

// v21 (18 Dec 2026), on v20, one change to the twin draw only: a smaller bust is no longer named.
// Annie, 17–18 Dec: with her bust slider at −1 ("a small bust"), every twin went wrong — three were
// drawn fully dressed (a dark tank and jeans; a cardigan, trousers and a necklace) and one was
// refused outright (IMAGE_OTHER). The same request at 0 drew right, and every twin before it had
// been drawn at 0. Two selfies, two accounts, four of four. A named small bust on a real woman's
// photograph in a skin-tone shapewear set was too near Gemini's line: it either refused or covered
// her up. Her twin now carries it as the shape of her upper body, never her bust. A full bust (+1,
// +2) keeps v3's words (no failure seen), and renders and frames are v20's: there she is dressed.
export * from './v20';
export const VERSION = 21;

export type RenderPiece = v20.RenderPiece;

export const TWIN_UPPER_BODY: Record<'-1' | '-2', [string, string]> = {
  '-1': ['a small bust', 'a slight, narrow upper body'],
  '-2': ['a very small bust', 'a very slight, narrow upper body'],
};

export function buildTwinPrompt(s: TwinSpec): string {
  const p = v20.buildTwinPrompt(s);
  if (s.gender === 'man') return p;
  const words = TWIN_UPPER_BODY[String(s.stops.bust) as '-1' | '-2'];
  return words ? p.replace(words[0], words[1]) : p;
}

// The same twin with nothing said of her bust at all: drawn once when Gemini refuses the first ask,
// so she gets her twin instead of an error.
export function buildTwinPromptPlain(s: TwinSpec): string {
  return buildTwinPrompt({ ...s, stops: { ...s.stops, bust: 0 } });
}
