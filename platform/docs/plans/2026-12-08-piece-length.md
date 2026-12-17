# A piece's length is hers to set (fix 3 of Jenny's feedback, 8 Dec 2026)

**Why.** Jenny (iOS 0.9.0, 7 Dec) saw an ankle-length skirt drawn mid-calf, a long turtleneck drawn
cropped and a jacket drawn cropped. PR #342 stops Robes guessing a length from a hanger photo and
lets her photo decide, but a hanger photo is often ambiguous, and today her only correction is a
note on one look (look-ask v6 `styled`), lost on the next look with the same piece.

**Decisions (Annie, 8 Dec):** she sets a length in two places, both writing the same value onto the
piece: a **Length** row on the piece page, and a length correction in a look's prompt. The length
is picked from **choices by kind of garment**. When it contradicts the piece's name, Robes **offers
to rename** (never renames by itself).

## Families

One table in `@robes/core` (`length.ts`), keyed from the piece's category / type:

| Family | Kinds | Choices |
|---|---|---|
| upper | Tops, Knitwear (not knit dresses), jackets and blazers | Cropped · Waist · Hip · Longline |
| coat | Outerwear coats, trenches, long cardigans | Hip · Thigh · Knee · Midi · Ankle |
| skirt | Skirts, dresses, knit dresses | Mini · Knee · Midi · Ankle · Floor |
| leg | Trousers, jeans, jumpsuits | Cropped · Ankle · Full length |
| shorts | Shorts | Short · Knee · Capri (Annie, 8 Dec) |
| — | Shoes, bags, accessories, other | no Length row |

Each choice has an id (`cropped`, `waist`, `hip`, `longline`, `thigh`, `knee`, `midi`, `ankle`,
`floor`, `mini`, `full`, `short`, `capri`), a label from `@robes/copy`, and the drawing's words
(`ankle-length, the hem at the ankle bone`).

## Storage (no migration)

`item_dna.length_hers` = the choice id, beside `detail_hers`; null clears it. It is hers: no read,
re-read or backfill writes it (reads only write `structural_dna`). `wardrobe.setLength` mirrors
`setDetail`. Data inventory line updated (her answer about her piece, rides into drawings).

## API (additive, step one of nothing: no app is broken)

- `UpdatePieceInput.length`: optional, a choice id or null. `PATCH /wardrobe/items/:id` writes it.
  A choice outside the piece's family is refused as `invalid_input`.
- `Piece.length`: optional, nullable. Old builds strip it; 0.9.0+ read it tolerantly.

## Piece page (web and native together)

- **Length** row in the PIECE section after Detail, only for a family: "Add" when empty, the
  choice's label when set. Web `components/wardrobe/piece-rows.tsx` + `piece-field-sheet.tsx`;
  native `features/wardrobe/PieceRows.tsx` + `PieceFieldSheet.tsx`.
- Its sheet: the family's choices as one list, tap is the answer (as Seasons), with Clear.
- **Rename offer:** if the name holds a length word that disagrees (`midi` on an Ankle skirt), a
  toast "Rename it Navy satin maxi skirt?" with **Rename**; the suggestion swaps only that word
  (`renameFor` in core). Names with no length word are left alone, nothing offered.

## Drawing (avatar v17, style-piece v16)

- Her length rides the garment line: "Its length: ankle-length, the hem at the ankle bone. This
  is hers and is true, whatever the photograph seems to show." Set on every piece that has one,
  photographed or not.
- Trousers: her `cropped` stands in for HEMS' full length (HEMS then says "to their cropped
  length"); `ankle` / `full` keep HEMS as it is.
- `look-render`, `look-frame` and `style-piece` read `length_hers` with the piece.

## Look prompt (look-ask v8)

- A `styled` note correcting a length on one of **her own pieces** also carries `length`, one of
  that piece's family's ids (the prompt is given each piece's choices). Proposals never do.
- `look_ask` writes it to the piece (`setLength`, system repo, her user id) as well as the look's
  styled note. The thread is unchanged: the change is shown, never told.
- **Revised (Annie, 9 Dec, testing on staging):** the length is never also a `styled` note on the
  look's row ("cropped" under the name broke the piece card; look-ask v9, and the job drops a
  note that was only the length). A name that says another length is renamed from the prompt
  to say hers ("Full length jeans" → "Cropped jeans"); a name with no length word is left alone.

## Tests

Core: families, `renameFor`. DB: `setLength` + cross-user. Route: write, clear, refused choice.
Prompts: v17 / v16 / look-ask v8 lines. Jobs: render carries length; look-ask writes it on an
owned piece only. Native jest + web component tests for the row, sheet and toast. Contract compat.

## Order

1. Core table + copy. 2. Repo + contract + route. 3. Web + native row, sheet, toast.
4. avatar v17 / style-piece v16 + job reads. 5. look-ask v8 + job write. One PR, stacked on #342.
