import { z } from 'zod';

// v1 (Annie, 17 Dec 2026): her twin is her reference portrait in the plain base layer, and every
// look is drawn over it. Drawn from her close-up, Gemini sometimes dressed it in what she wore in
// the photo (a cardigan, tee and necklace; a tank and jeans), and a clothed twin then leaks into
// every look. Each twin is looked at once drawn; one that is dressed is drawn again, never kept.
export const FEATURE = 'avatar.twin.check';
export const VERSION = 1;

export const Output = z.object({ base_layer_only: z.boolean() });
export type Output = z.infer<typeof Output>;

export const SYSTEM =
  'You check reference portraits for Robes, a wardrobe app. Each portrait must show one person wearing only a plain base layer: a fitted tank top or T-shirt and fitted shorts, both in one soft neutral tone close to their skin, barefoot. You answer one question about one image, by looking, never by guessing.';

export const USER = `Is the person in this image wearing ONLY the plain base layer — a fitted tank top or T-shirt and matching fitted shorts in one soft neutral tone close to their skin?
Answer base_layer_only: false if they wear anything else: a cardigan, jumper, jacket, shirt, blouse, dress, skirt, jeans, trousers or leggings; a top or shorts in a clear colour, denim, print or pattern; shoes or socks; a necklace, earrings, bracelet, watch, bag or other accessory.
Answer true when the base layer is all they wear, whatever the framing, pose or background.`;

export function fakeOutput(): Output {
  return { base_layer_only: true };
}
