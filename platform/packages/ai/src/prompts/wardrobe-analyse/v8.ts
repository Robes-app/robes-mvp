import * as v7 from './v7';

// v8 (a Sydney tester, 13 Dec 2026): a screenshot of a Pinterest pin was read from the wrong
// garment. The pin's photo was a white broderie set (a cropped top with long balloon sleeves and a
// maxi skirt); its "more like this" row held a small picture of a short-sleeve blouse with a Peter
// Pan collar on a hanger, and the read named, shaped and detailed that blouse. Every drawing of
// her top then followed the read, whatever her photo showed. In a screenshot of an app or a shop,
// only the page's main photo is read; the title or caption beside it says which piece it is.
export * from './v7';
export const VERSION = 8;

export const SCREENSHOT_RULE = `SCREENSHOTS: when the photo is a screenshot of an app, a shop or a social page (a phone's status bar, buttons, icons, prices, a product title or caption, a grid of other pictures), read ONLY the page's main photo, the largest one. Ignore every smaller picture: thumbnails, "more like this" or "you may also like" rows, other posts, ads and the app's own icons, however clearly they show a garment. The page's title or caption names the piece shown: use it to tell which garment of the main photo is the piece (a "top" from a set photo is the top, not the skirt), and read that garment as the main photo shows it.
`;

export function buildUser(): string {
  return v7.buildUser().replace(v7.LENGTH_RULE, `${v7.LENGTH_RULE}${SCREENSHOT_RULE}`);
}

export function toPiece(out: v7.Output): v7.AnalysedPiece {
  const piece = v7.toPiece(out);
  return { ...piece, itemDna: { ...piece.itemDna, prompt_version: VERSION } };
}
