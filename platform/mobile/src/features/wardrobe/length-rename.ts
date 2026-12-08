import type { UpdatePieceInput } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import { type LengthPiece, renameFor } from '@robes/core/wardrobe';
import type { ToastOptions } from '@robes/ui-native';

// Once her length has saved, a name that says another length ("midi" on an ankle skirt) is offered
// renamed with Rename in the toast (plan 2026-12-08-piece-length); Robes never renames by itself.
// `saved` is the piece as the save returned it. Web twin:
// app/src/components/wardrobe/length-rename.ts.
export function lengthRenameToast(
  saved: LengthPiece,
  input: UpdatePieceInput | undefined,
  onRename: (label: string) => void,
): ToastOptions | null {
  if (!input?.length) return null;
  const name = renameFor(saved, input.length);
  if (!name) return null;
  return {
    message: wardrobe.length.renameOffer(name),
    action: { label: wardrobe.length.rename, onPress: () => onRename(name) },
  };
}
