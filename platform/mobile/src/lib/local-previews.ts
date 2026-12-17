// Her own photo, shown while the server makes its renditions, so a replaced photo never reads
// blank. Kept by asset, outside any screen: a page she leaves and comes back to still has it.
// Web twin: app/src/lib/local-previews.ts.
// shortcut: lives until the app is closed; after that a pending photo shows its skeleton.
const previews = new Map<string, string>();

export function rememberPreview(assetId: string, uri: string): void {
  previews.set(assetId, uri);
}

export function localPreview(assetId: string | null | undefined): string | null {
  return (assetId && previews.get(assetId)) || null;
}
