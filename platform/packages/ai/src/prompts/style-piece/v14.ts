import { photoLeads } from '../garments';
import * as v13 from './v13';

// v14 (a tester's look, Dec 2026): her "Black elasticated lounge pant", a generic name the old app
// gave it, was drawn as cuffed sweatpants though its photograph was sent. On the frame's garment
// lines a photographed piece's photograph now decides its cut, length, hem, fabric and colour, and
// its name only says which piece it is (garments.ts photoLeads, shared with avatar v13). A piece
// drawn from words alone keeps v13's line. Her figure line rides in as `figure`, from avatar's
// twinFigureLine (height bands from avatar v13). Everything else is v13's.
export * from './v13';
export const VERSION = 14;

export function buildImagePrompt(...args: Parameters<typeof v13.buildImagePrompt>): string {
  return photoLeads(v13.buildImagePrompt(...args));
}
