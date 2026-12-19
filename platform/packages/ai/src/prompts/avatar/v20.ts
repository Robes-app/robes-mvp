import * as v19 from './v19';

// v20 (14 Dec 2026), on v19: shoes are worn as a pair, a dress is drawn as a dress, and a redraw can
// keep the picture she already has.
// - Not taken: a line telling the photograph to outrank a wrong read (a Sydney tester, 13 Dec: her
//   top read from Pinterest's "more like this" row as a short-sleeve Peter Pan blouse). The trial of
//   14 Dec drew the wrong blouse with it as without it; with the words "White top" alone it drew her
//   top both times. A wrong read is fixed where pieces are read (wardrobe-analyse), not here.
// - Abby, 12 Dec: a piece filed as a dress but named "camisole top" was drawn as a cami under a
//   vest. A dress is now drawn as a dress whatever its name says.
// - Abby, 12 Dec: the sandal's shop photo shows one shoe; the redraw put one sandal on her foot and
//   the other on the floor beside her, one foot bare. Shoes are worn as the pair, one on each foot,
//   and "in open shoes her feet are bare" no longer reads as barefoot.
// - Abby, 12 Dec ("it suddenly made the dress long and the necklace look crazy"): every redraw drew
//   the whole look anew, so what the prompt leaves open (a hem, how a necklace sits) was re-rolled.
//   A redraw now sends the look's last fresh picture as the last image and lists every change made
//   since it (`anchoredRender`). The redraw trials of 13 Dec: anchored on the previous picture, the
//   hem held through five changes where fresh draws swung mini to midi, but colour warmed and
//   small things went missing as copies of copies built up; anchored on the last fresh picture with
//   every change since, nothing compounded. Her face and figure come from her model alone.
export * from './v19';
export const VERSION = 20;

export type RenderPiece = v19.RenderPiece;

const BARE_FEET = 'in open shoes her feet are bare';
const BARE_FEET_IN = 'in open shoes she wears no socks: her bare feet are in the shoes';
const BARE_FEET_HIS = 'in open shoes his feet are bare';
const BARE_FEET_IN_HIS = 'in open shoes he wears no socks: his bare feet are in the shoes';

export function pairLine(gender: 'woman' | 'man'): string {
  const her = gender === 'man' ? 'his' : 'her';
  const she = gender === 'man' ? 'He' : 'She';
  return `${she} wears the pair, one shoe on each foot. A photograph of them may show one shoe alone, or the pair set down at an angle: that is how they were photographed, never how ${she.toLowerCase()} wears them — no shoe is set down, carried or shown off ${her} feet.`;
}

// A piece filed as a dress whose name calls it a top (Abby's "camisole top" in Dresses).
const TOP_WORD =
  /\b(tops?|tees?|t-shirts?|shirts?|blouses?|camis(oles)?|tanks?|vests?|bodysuits?|corsets?|bustiers?)\b/i;
const DRESS_WORD = /\b(dress(es)?|gowns?|jumpsuits?|playsuits?|kaftans?|caftans?|slips?)\b/i;
export const IS_A_DRESS =
  'It is a dress, whatever its name says: one garment worn on its own from the shoulders down, never a top over something else.';

export function namedTopFiledDress(p: Pick<RenderPiece, 'name' | 'category'>): boolean {
  return p.category === 'Dresses' && TOP_WORD.test(p.name) && !DRESS_WORD.test(p.name);
}

// The garment list's lines, one per piece in order (as garments.ts reads them).
function garmentLineIndexes(lines: readonly string[], n: number): number[] | null {
  const at = lines.flatMap((l, i) => (l.startsWith('- ') ? [i] : [])).slice(0, n);
  return at.length === n ? at : null;
}

function asWorn(gender: 'woman' | 'man', prompt: string, pieces: readonly RenderPiece[]): string {
  const lines = prompt.split('\n');
  const at = garmentLineIndexes(lines, pieces.length);
  if (at) {
    pieces.forEach((p, k) => {
      const i = at[k] as number;
      let line = lines[i] as string;
      if (namedTopFiledDress(p)) line = `${line} ${IS_A_DRESS}`;
      if (p.category === 'Shoes') line = `${line} ${pairLine(gender)}`;
      lines[i] = line;
    });
  }
  return lines.join('\n').replace(BARE_FEET, BARE_FEET_IN).replace(BARE_FEET_HIS, BARE_FEET_IN_HIS);
}

type Rest<F> = F extends (g: never, p: never, ...rest: infer R) => string ? R : never;

export function buildRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v19.buildRenderPrompt>
): string {
  return asWorn(gender, v19.buildRenderPrompt(gender, pieces, ...rest), pieces);
}

export function buildFrameRenderPrompt(
  gender: 'woman' | 'man',
  pieces: readonly RenderPiece[],
  ...rest: Rest<typeof v19.buildFrameRenderPrompt>
): string {
  return asWorn(gender, v19.buildFrameRenderPrompt(gender, pieces, ...rest), pieces);
}

// ---- The anchored redraw ----

// A piece on the look as its last fresh picture drew it, or as it is now: enough to say what
// changed in the drawing's words.
export interface RackEntry {
  // Her piece's id, or a proposal's key: the same piece keeps it across changes.
  key: string;
  name: string;
  category?: string | null;
  // How it is worn, as the look's styling notes it.
  styled?: string | null;
  // Where its hem falls, in the drawing's words, when she set it or its name says it.
  length?: string | null;
}

const MAX_CHANGES = 8;
const clip = (s: string, n = 120) => s.replace(/\s+/g, ' ').trim().slice(0, n);
const the = (e: RackEntry) => `the ${clip(e.name)}`;

// Every change from the picture's rack to the rack now, in the drawing's words: a piece in the
// same category out and another in is a swap; otherwise taken off, or added; a piece whose
// styling changed is worn the new way. [] when nothing changed.
export function changesSince(before: readonly RackEntry[], now: readonly RackEntry[]): string[] {
  const was = new Map(before.map((e) => [e.key, e]));
  const is = new Map(now.map((e) => [e.key, e]));
  const gone = before.filter((e) => !is.has(e.key));
  const added = now.filter((e) => !was.has(e.key));
  const out: string[] = [];
  for (const e of added) {
    const swapped = gone.findIndex((g) => g.category && g.category === e.category);
    if (swapped >= 0) {
      const [g] = gone.splice(swapped, 1) as [RackEntry];
      out.push(`${the(g)} is replaced by ${the(e)}.`);
    } else {
      out.push(`${the(e)} is added.`);
    }
  }
  for (const g of gone) out.push(`${the(g)} is taken off, and nothing takes its place.`);
  for (const e of now) {
    const w = was.get(e.key);
    if (!w) continue;
    const a = clip(w.styled ?? '', 100);
    const b = clip(e.styled ?? '', 100);
    if (a !== b) out.push(b ? `${the(e)} is now worn ${b}.` : `${the(e)} is worn as it is made.`);
  }
  return out.slice(0, MAX_CHANGES);
}

// A change an edit of the picture cannot carry, so the redraw is drawn fresh (Annie, 19 Dec 2026):
// a piece whose length changed. The anchor line keeps every other piece "the same length, hem" as
// the picture draws it, so her jumper set to cropped stayed long.
export function needsFresh(before: readonly RackEntry[], now: readonly RackEntry[]): boolean {
  const was = new Map(before.map((e) => [e.key, e]));
  return now.some((e) => {
    const w = was.get(e.key);
    return w !== undefined && (w.length ?? null) !== (e.length ?? null);
  });
}

// A redraw is anchored only while the picture still holds most of the look: past this many
// changes, or with nothing changed (she asked for the same look drawn again), it is drawn fresh.
export const MAX_ANCHORED_CHANGES = 3;

export function anchorLine(n: number, changes: readonly string[]): string {
  return `IMAGE ${n} is the picture of this look she already has: use it for the clothes, pose, framing, light and backdrop only. Her face, hair, skin tone and figure come from IMAGE 1 alone, never from IMAGE ${n}. Since IMAGE ${n}, only this has changed: ${changes.join(' ')} Take what IMAGE ${n} shows in its place away. Every other piece stays exactly as IMAGE ${n} draws it — the same length, hem, fit, drape, colour and detail — except that a piece beside a change moves only as much as wearing the new piece needs (a coat opens to show a new top beneath it; a done-up coat with nothing listed under it stays done up).`;
}

// The render prompt with the anchor line before NOTHING UNLISTED. The picture rides as IMAGE n,
// after every other reference.
// A prompt for one piece on her base layer has no NOTHING UNLISTED line (v11), so nowhere to anchor:
// such a redraw is drawn fresh (Rachel, 18 Dec: a look cut down to its dress failed outright).
export function canAnchor(prompt: string): boolean {
  return prompt.includes('NOTHING UNLISTED:');
}

export function anchoredRender(prompt: string, n: number, changes: readonly string[]): string {
  const at = prompt.indexOf('NOTHING UNLISTED:');
  if (at < 0) throw new Error('the prompt has no "NOTHING UNLISTED:" to anchor before');
  return `${prompt.slice(0, at)}${anchorLine(n, changes)} ${prompt.slice(at)}`;
}
