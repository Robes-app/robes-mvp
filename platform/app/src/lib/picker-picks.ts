// What is ticked in the piece picker (PiecePicker): her pieces, wishes, and the Shop pieces whose
// save is still in flight (Shop tab design, 2 Dec, note eng1). A Shop piece is filed to her
// wishlist at the tick and joins the picks as that wish, so the look receives a wish whichever tab
// it was ticked on. `single` is a swap: one pick across all three tabs. Pure, so both the rules
// and the races (an untick before the save lands) are tested here.
export interface Picks<P extends { id: string }, W extends { id: string }> {
  pieces: readonly P[];
  wishes: readonly W[];
  // Catalogue ids ticked on SHOP, shown ticked at once while the wish is filed.
  saving: readonly string[];
  // The picked wishes that were ticked on SHOP, by wish id (counted when she confirms).
  fromShop: readonly string[];
}

export const NO_PICKS: Picks<never, never> = { pieces: [], wishes: [], saving: [], fromShop: [] };

type AnyPicks<P extends { id: string }, W extends { id: string }> = Picks<P, W>;
const has = (list: readonly { id: string }[], id: string) => list.some((x) => x.id === id);
const cleared = <P extends { id: string }, W extends { id: string }>(): AnyPicks<P, W> => NO_PICKS;

export function pickPiece<P extends { id: string }, W extends { id: string }>(
  picks: AnyPicks<P, W>,
  piece: P,
  single: boolean,
): AnyPicks<P, W> {
  if (has(picks.pieces, piece.id))
    return { ...picks, pieces: picks.pieces.filter((x) => x.id !== piece.id) };
  return single
    ? { ...cleared<P, W>(), pieces: [piece] }
    : { ...picks, pieces: [...picks.pieces, piece] };
}

function addWish<P extends { id: string }, W extends { id: string }>(
  picks: AnyPicks<P, W>,
  wish: W,
  single: boolean,
  shop: boolean,
): AnyPicks<P, W> {
  const base = single ? cleared<P, W>() : picks;
  return {
    ...base,
    wishes: has(base.wishes, wish.id) ? base.wishes : [...base.wishes, wish],
    fromShop: shop ? [...base.fromShop.filter((id) => id !== wish.id), wish.id] : base.fromShop,
  };
}

const dropWish = <P extends { id: string }, W extends { id: string }>(
  picks: AnyPicks<P, W>,
  wishId: string,
): AnyPicks<P, W> => ({
  ...picks,
  wishes: picks.wishes.filter((x) => x.id !== wishId),
  fromShop: picks.fromShop.filter((id) => id !== wishId),
});

// A tick on the WISHLIST tab.
export function pickWish<P extends { id: string }, W extends { id: string }>(
  picks: AnyPicks<P, W>,
  wish: W,
  single: boolean,
): AnyPicks<P, W> {
  return has(picks.wishes, wish.id)
    ? dropWish(picks, wish.id)
    : addWish(picks, wish, single, false);
}

// A Shop result reads ticked while its save is in flight and once its wish is among the picks.
export const shopTicked = <P extends { id: string }, W extends { id: string }>(
  picks: AnyPicks<P, W>,
  productId: string,
  wish: { id: string } | undefined,
): boolean =>
  picks.saving.includes(productId) || (wish !== undefined && has(picks.wishes, wish.id));

// A tap on a Shop result's photo. `wish`: the wish it already is, when she saved it before. A
// piece not saved yet is ticked at once and waits in `saving` for `shopSaved`; the caller files
// it. An untick only unpicks: the wish stays on her wishlist.
export function tickShop<P extends { id: string }, W extends { id: string }>(
  picks: AnyPicks<P, W>,
  productId: string,
  wish: W | undefined,
  single: boolean,
): AnyPicks<P, W> {
  if (picks.saving.includes(productId))
    return { ...picks, saving: picks.saving.filter((id) => id !== productId) };
  if (wish && has(picks.wishes, wish.id)) return dropWish(picks, wish.id);
  if (wish) return addWish(picks, wish, single, true);
  return single
    ? { ...cleared<P, W>(), saving: [productId] }
    : { ...picks, saving: [...picks.saving, productId] };
}

// The save landed: the wish takes the tick's place, unless she unticked it meanwhile.
export function shopSaved<P extends { id: string }, W extends { id: string }>(
  picks: AnyPicks<P, W>,
  productId: string,
  wish: W,
): AnyPicks<P, W> {
  if (!picks.saving.includes(productId)) return picks;
  const rest = { ...picks, saving: picks.saving.filter((id) => id !== productId) };
  return addWish(rest, wish, false, true);
}

// The save failed: the tick comes off.
export const shopFailed = <P extends { id: string }, W extends { id: string }>(
  picks: AnyPicks<P, W>,
  productId: string,
): AnyPicks<P, W> => ({ ...picks, saving: picks.saving.filter((id) => id !== productId) });

// Her heart taken off a Shop piece: it is no wish any more, so it is no pick either.
export const unwished = dropWish;

export const pickCount = (picks: AnyPicks<{ id: string }, { id: string }>): number =>
  picks.pieces.length + picks.wishes.length + picks.saving.length;
