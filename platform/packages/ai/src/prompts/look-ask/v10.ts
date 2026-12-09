import { bareUnderLayers } from '../garments';
import * as v9 from './v9';

// v10 (Annie, 9 Dec 2026): a coat or jacket with nothing under it is drawn done up (avatar v18),
// since a bare chest under an open coat is a picture Gemini refuses. So on such a look, "wear it
// open" changes nothing: Robes says it needs a top under it and offers to add one, and her yes adds
// it (v4's "adds"); once a top is on the look, "open" is styled as before. Any other way of wearing
// it (buttoned, belted, collar up) stands as usual. Everything else is v9's.
export * from './v9';
export const VERSION = 10;

export function nothingUnder(names: readonly string[]): string {
  const the = names.map((n) => `the ${n.slice(0, 80)}`).join(' and ');
  return `NOTHING UNDER ${the.toUpperCase()}: the look has no top, dress or swimsuit, so it is drawn done up. When she asks for it worn open, unbuttoned, undone or unzipped, nothing changes: intent "none", "styled" [], and reply in one or two short sentences that it needs a top under it to be worn open, offering to add one ("It needs something under it to wear open. Shall I add a top?"). When she says yes, put a top that suits the look in "adds", as for any piece to ADD, and the note "open" on that layer in "styled". Done up, belted or any other way of wearing it is styled as usual.`;
}

export function buildSystem(ctx: v9.AskContext): string {
  const s = v9.buildSystem(ctx);
  const open = bareUnderLayers(ctx.rack);
  return open.length ? `${s}\n${nothingUnder(open.map((r) => r.name))}` : s;
}
