// The longest name Robes gives a look (Annie, 3 Dec 2026): one line on a Lookbook tile, two
// across a 390pt phone at the tile's 16pt title (Cormorant Light averages ~6.3pt a character over
// the ~143pt the title has). Her own names are hers, verbatim, up to the column's 120.
export const ROBES_LOOK_NAME_MAX = 22;

// Words a name never ends on once cut short ("Velvet for the" → "Velvet").
const DANGLING = new Set([
  'a',
  'an',
  'and',
  'the',
  'for',
  'with',
  'of',
  'in',
  'on',
  'to',
  'at',
  '&',
]);

// A name Robes wrote, short enough to read whole on a tile: its ", styled" goes first, then whole
// words from the end; a first word longer than the limit is cut at the limit.
export function robesLookName(raw: string, max = ROBES_LOOK_NAME_MAX): string {
  const name = raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.\s]+$/, '');
  if (name.length <= max) return name;
  const base = name.replace(/,\s*styled$/i, '');
  if (base.length <= max) return base;
  const words = base.split(' ');
  const kept: string[] = [];
  for (const word of words) {
    if ([...kept, word].join(' ').length > max) break;
    kept.push(word);
  }
  while (
    kept.length > 1 &&
    DANGLING.has((kept.at(-1) ?? '').toLowerCase().replace(/[,;:–—-]+$/, ''))
  ) {
    kept.pop();
  }
  const cut = kept.join(' ').replace(/[\s,;:–—-]+$/, '');
  return cut || base.slice(0, max).trim();
}
