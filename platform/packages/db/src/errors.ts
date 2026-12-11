export class QuotaExceeded extends Error {
  constructor(readonly resetAt: Date) {
    super('quota_exceeded');
  }
}

// Admin repository called by a user who isn't an admin (defence in depth behind route auth).
export class NotAdmin extends Error {
  constructor() {
    super('not_admin');
  }
}

// A brief list already holds BRIEF_KEPT_MAX kept lines (server safety cap; 409 conflict).
export class BriefListFull extends Error {
  constructor(readonly list: string) {
    super('brief_list_full');
  }
}

// The Hero Rack holds ten (legacy __waHeroToggle); a star with all ten taken writes nothing (409).
export class HeroRackFull extends Error {
  constructor() {
    super('hero_rack_full');
  }
}

// Stylist first looks (plan 2026-12-10): the account has a set open with another stylist, or has
// had its set already (a set lands once, S9); a set or look that isn't open can't be changed.
export class StylistSetTaken extends Error {
  constructor(readonly claimedBy: string | null) {
    super('stylist_set_taken');
  }
}
export class StylistSetSent extends Error {
  constructor() {
    super('stylist_set_sent');
  }
}
export class StylistSetClosed extends Error {
  constructor() {
    super('stylist_set_closed');
  }
}
// A look with nothing on its rack has nothing to draw.
export class StylistLookEmpty extends Error {
  constructor() {
    super('stylist_look_empty');
  }
}
// A workbench look is tagged only with tags she has (her list, as it stands): a stylist never
// adds one to it (plan 2026-12-10-stylist-first-looks, Annie 10 Dec).
export class NotHerTag extends Error {
  constructor(readonly labels: readonly string[]) {
    super('not_her_tag');
  }
}
// Send waits until every look ticked is ready (plan 2026-12-10 §5.5): named, something on its rack
// (her pieces, pieces to find, or both: Annie, 11 Dec), none of her pieces deleted since, and drawn
// on her for the rack as it stands.
export type StylistNotReadyReason = 'name' | 'pieces' | 'deleted' | 'picture';
export class StylistSetNotReady extends Error {
  constructor(
    readonly looks: readonly { position: number; reasons: readonly StylistNotReadyReason[] }[],
  ) {
    super('stylist_set_not_ready');
  }
}
// A rack may hold only the account's own pieces, as they stand (not deleted).
export class NotHerPiece extends Error {
  constructor(readonly pieceIds: readonly string[]) {
    super('not_her_piece');
  }
}
