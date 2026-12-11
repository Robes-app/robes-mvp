import type { StylistBench } from '@robes/contracts';

export type SendNeed = 'name' | 'pieces' | 'deleted' | 'picture';

// What each look still needs before it can be sent, as the server checks it (repos.stylist.send):
// a name, something on its rack (her pieces, pieces to find, or both), none of her pieces deleted
// since, and a drawing of the rack as it stands. Empty when the looks can go.
export function sendNeeds(
  bench: Pick<StylistBench, 'looks' | 'pieces'>,
): { look: number; needs: SendNeed[] }[] {
  const hers = new Set(bench.pieces.map((p) => p.id));
  return bench.looks.flatMap((l) => {
    const needs: SendNeed[] = [];
    if (!l.name.trim()) needs.push('name');
    if (l.pieces.length + l.proposals.length === 0) needs.push('pieces');
    if (l.pieces.some((p) => !hers.has(p.pieceId))) needs.push('deleted');
    if (l.frame.status !== 'ready' || l.frame.stale || !l.frame.image) needs.push('picture');
    return needs.length ? [{ look: l.position + 1, needs }] : [];
  });
}
