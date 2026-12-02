// The sparkle on a Shop piece's page (Shop tab design, 2 Dec): the piece is saved, and her wish's
// page opens with its style box already up. Which wish that is rides here for the one opening,
// never in the address, so coming back to the wish later opens its page at rest.
let styling: string | null = null;

export function openStyled(wishId: string): void {
  styling = wishId;
}

// Read, not taken, so a second render reads it too; the page clears it once it has opened.
export const opensStyled = (wishId: string): boolean => styling === wishId;

export function styledOpened(): void {
  styling = null;
}
