import { z } from 'zod';
import * as v7 from './v7';

// v8 (plan 2026-12-08-piece-length; Jenny, 7 Dec 2026). A length she corrects in the prompt ("it
// goes to my ankles") was a note on that one look, lost on the next look with the same piece. Now,
// for a piece she owns, the answer also names the length from that piece's own choices, and the
// job keeps it on the piece, as if she had set its Length row. The "styled" note still carries it
// in her words for this look. Everything else is v7's.
export * from './v7';
export const VERSION = 8;

export interface RackRow extends v7.RackRow {
  // Her piece's length choices (@robes/core lengthChoicesOf); none for a proposal.
  lengths?: readonly string[];
}

export interface AskContext extends Omit<v7.AskContext, 'rack'> {
  rack: RackRow[];
}

export const Output = v7.Output.extend({
  lengths: z.array(z.object({ i: z.number().int(), length: z.string().max(20) })).max(10),
});
export type Output = z.infer<typeof Output>;

export function buildSystem(ctx: AskContext): string {
  const rows = ctx.rack.flatMap((r, i) =>
    r.owned && r.lengths?.length ? [`[${i}] ${r.lengths.join(', ')}`] : [],
  );
  const lengths = rows.length
    ? `HOW LONG HER PIECES ARE: when she says how long one of her own pieces ("hers") really is — "it goes to my ankles", "they're cropped", "it's a long jumper" — besides the "styled" note, put {i, length} in "lengths", the length one of that row's choices below, the nearest to what she said. Only her own pieces, only when she says their length; otherwise "lengths" is [].\n${rows.join('\n')}`
    : '"lengths" is always [].';
  return `${v7.buildSystem(ctx)}\n\n${lengths}`;
}

// The lengths she gave her own pieces, safe against what was sent: a row of hers, a choice of its
// own, one per row.
export function lengthsOf(
  out: Output,
  ctx: Pick<AskContext, 'rack'>,
): { i: number; length: string }[] {
  const seen = new Set<number>();
  return (out.lengths ?? []).flatMap((l) => {
    const row = ctx.rack[l.i];
    if (!row?.owned || seen.has(l.i) || !row.lengths?.includes(l.length)) return [];
    seen.add(l.i);
    return [{ i: l.i, length: l.length }];
  });
}

export function fakeOutput(...args: Parameters<typeof v7.fakeOutput>): Output {
  return { ...v7.fakeOutput(...args), lengths: [] };
}
