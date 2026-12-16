import { JOB_KINDS, LEGACY_CATEGORIES } from '@robes/core';
import { ADD_DESTINATIONS } from '@robes/core/add-flow';
import { HOME_STEPS } from '@robes/core/home';
import { ASK_REASONS, DOCK_STATES, LOOK_STATUSES } from '@robes/core/looks';
import { STYLE_TYPE_NAMES } from '@robes/core/style-dna';
import { WARDROBE_STAGES } from '@robes/core/wardrobe-box';
import { z } from 'zod';

// One catalogue for web, native and server (infrastructure.md §9). Props are ids, counts, booleans
// and enums only (SEC-83): never names, labels, brands, emails, free text, prompts or photo URLs —
// beta's `out`/`in`/`label` piece names are dropped on purpose. Names are beta's (legacy
// `_rbTrack`, legacy-app-history.md) so the funnels read the same; keep their keys where the
// platform has the same act. Both clients call `track` from the twin of each surface.
const none = z.object({}).strict();
const count = z.number().int().min(0);
const status = z.enum(LOOK_STATUSES);
const category = z.enum(LEGACY_CATEGORIES);
// Where a look prompt sits (a look in each state, a day page), and where a new-look box sits:
// home, or the create box (the Lookbook, Create, a piece page).
const askSurface = z.enum(['suggested', 'draft', 'saved', 'day']);
const boxSurface = z.enum(['home', 'create', 'piece']);
const bellKind = z.enum(['twin', 'dna', 'observations', 'receipts', 'diary', 'overnight']);
const askIntent = z.enum(['swap', 'back', 'rule', 'styled', 'clarify', 'draft', 'none', 'picture']);
// The docked prompt (docked prompt PRD, Analytics): its three states, and how many changes she
// has sent on the look this session (0 for the first look).
const dockState = z.enum(DOCK_STATES);
const changeN = count;
// A style type by its stored name (an enum of both sets, never free text), and where she picked it.
const styleType = z.enum(STYLE_TYPE_NAMES as [string, ...string[]]);
const styleSurface = z.enum(['onboarding', 'style_dna']);

export const EVENTS = {
  // A page is shown (web, after consent).
  $pageview: none,
  // Server: onboarding is finished (me.onboarding.complete).
  onboarding_completed: none,
  // Server: a generation job is queued.
  job_started: z.object({ kind: z.enum(JOB_KINDS) }).strict(),

  // Onboarding: a step is shown, answered, or left empty (styles, brands and colours may be).
  // 'piece' stays for builds that still carry the first-piece step.
  onboarding_step: z
    .object({
      step: z.enum([
        'name',
        'identity',
        'styles',
        'brands',
        'colours',
        'piece',
        // The eight-step flow's capture steps (onboarding PRD, 17 Nov).
        'looks',
        'pieces',
        'twin',
        'outfit',
      ]),
      outcome: z.enum(['shown', 'answered', 'skipped']),
    })
    .strict(),
  // A capture step done (onboarding PRD): how many photos she kept there; never which.
  onboarding_captured: z
    .object({ step: z.enum(['looks', 'pieces', 'twin', 'outfit']), n: count })
    .strict(),
  // Get started: how many styles, brands and colours she marked; never which (which styles she
  // holds is read from style_type_toggled).
  onboarding_answered: z.object({ styles: count, brands: count, colours: count }).strict(),
  // A heart on a style card: which style, on or off, and how many she holds after the tap.
  style_type_toggled: z
    .object({ surface: styleSurface, style: styleType, on: z.boolean(), count })
    .strict(),
  // A fourth style tapped while she holds three: blocked.
  style_type_cap_hit: z.object({ surface: styleSurface, style: styleType }).strict(),

  // Add pieces: the in-app camera opens.
  camera_opened: none,
  // Capture a look (PRD 1c): Use photo made a draft from her photograph (`day` when Home's day
  // opened the camera).
  look_captured: z.object({ day: z.boolean() }).strict(),
  // The Rack of a look from her photograph: she asked for its pieces, and what she did with one.
  look_pieces_asked: none,
  look_piece_filed: z
    .object({ how: z.enum(['match', 'suggested', 'add', 'remove', 'wish', 'new_wish']) })
    .strict(),
  // Add pieces: the camera hands its shots to Review.
  camera_filed: z.object({ n: count }).strict(),
  // Review: a photo's (or a link's) answered pieces are filed.
  pieces_filed: z
    .object({
      source: z.enum(['photo', 'link']),
      n: count,
      skipped: count,
      to: z.enum(ADD_DESTINATIONS),
    })
    .strict(),
  // A piece lands in her wardrobe or wishlist, one event per piece.
  wardrobe_added: z
    .object({
      source: z.enum(['photo', 'link', 'hand', 'onboarding']),
      batch_n: count,
      batch_i: count,
    })
    .strict(),

  // She opens a piece's shop page: from her wish's page, or from a piece Robes picked for a look
  // before it is hers (ProposalDetail). Only where it was opened; never the link or the shop.
  shop_opened: z.object({ from: z.enum(['wish', 'piece_to_find', 'shop']) }).strict(),
  // The Shop (look prompt PRD M): a search came back, a piece was hearted, pieces were added to a
  // look. Where and how many; never her words, the piece or the shop.
  // `swap` and `add` name the picker's two uses (Shop, Wardrobe & Wishlist PRD, 2 Dec: prompts
  // sent from Shop, Swap and Add pieces are counted apart); `picker` is what older builds send.
  // Link import (handoff, 16 Dec 2026): `domain` is the shop's host ("dior.com"), never the link,
  // and only ever a hostname (z.hostname rejects words); `entry` is where the link was pasted.
  link_import_started: z
    .object({ domain: z.hostname().max(253), entry: z.enum(['add_pieces', 'shop']) })
    .strict(),
  link_import_blocked: z
    .object({ domain: z.hostname().max(253), entry: z.enum(['add_pieces', 'shop']) })
    .strict(),
  link_import_timeout: z
    .object({ domain: z.hostname().max(253), entry: z.enum(['add_pieces', 'shop']) })
    .strict(),
  shop_searched: z
    .object({ surface: z.enum(['wardrobe', 'picker', 'swap', 'add']), results: count })
    .strict(),
  shop_wishlisted: z.object({ surface: z.enum(['wardrobe', 'picker', 'swap', 'add']) }).strict(),
  shop_pieces_added: z.object({ count }).strict(),
  // A starter pill under the Shop's prompt was tapped; never which.
  shop_starter_tapped: z.object({}).strict(),
  // A wish became a piece she owns, from its page's Save to wardrobe.
  wish_saved_to_wardrobe: z.object({}).strict(),
  // The wardrobe sheet opens to swap a piece or add one.
  swap_drawer_opened: z.object({ mode: z.enum(['swap', 'add', 'match']) }).strict(),
  // The look editor: a piece is swapped in (`surface` is the look's state).
  piece_swapped: z.object({ surface: status, cat: category }).strict(),
  // The look editor: a piece is added to the rack.
  look_piece_added: z.object({ surface: status, cat: category }).strict(),
  // The look editor: a row is taken off the rack.
  look_piece_removed: z.object({ surface: status }).strict(),
  // The look editor: Update commits a saved look's edits.
  look_updated: z.object({ pieces: count }).strict(),
  // Save: a suggestion or a draft becomes a saved look.
  look_created: z
    .object({
      from: z.enum(['suggested', 'draft']),
      pieces: count,
      proposed: count,
      anchored: z.boolean(),
      // Changes she sent through the prompt before saving (0 when none).
      changes: count,
    })
    .strict(),
  // The diary sheet: a look is pinned to a day (0 today, negative never — that is a wear).
  look_pinned: z.object({ offset_from_today: z.number().int() }).strict(),
  // The diary sheet: a wear is recorded (today or a day gone by).
  wear_confirmed: z
    .object({ source: z.enum(['diary']), pieces: count, offset_from_today: z.number().int() })
    .strict(),
  // A look's record of wears: one wear is deleted.
  wear_undone: none,

  // The look prompt opens on a look.
  look_prompt_opened: z.object({ surface: askSurface }).strict(),
  // The docked prompt moves between the sparkle, the bar and the open thread.
  dock_state_changed: z
    .object({ from: dockState, to: dockState, context: z.enum(['draft', 'saved']) })
    .strict(),
  // The look prompt: she sends an ask (`chars` counts her words; `from_draft` sends Robes' wording;
  // `kind` what she sent: words alone, reasons, a piece from Which piece?, or Restyle it all;
  // `change_n` which change on the look this is, from 1).
  look_prompt_sent: z
    .object({
      surface: askSurface,
      chars: count,
      from_draft: z.boolean(),
      kind: z.enum(['typed', 'reason', 'piece', 'restyle']),
      change_n: changeN,
    })
    .strict(),
  // The look prompt: Robes' answer changed rows on the rack.
  look_prompt_applied: z.object({ surface: askSurface, intent: askIntent, slots: count }).strict(),
  // The look prompt folds (×), after `turns` asks.
  look_prompt_closed: z.object({ surface: askSurface, turns: count }).strict(),
  // The draft's thread (plan 2026-11-03): Dress it again, with what she said is not right or as
  // another take; the model asked to wear `pending` changes.
  draft_redressed: z.object({ surface: askSurface, asked: z.boolean() }).strict(),
  draft_model_updated: z.object({ surface: askSurface, pending: count }).strict(),
  // The feedback thread (look prompt PRD F, M): her thumb on Robes' question; and a change sent
  // from it — the reason she tapped (`several` for more than one, `none` for words alone),
  // whether words rode with it, and whether it adjusted the look or restyled it all.
  look_feedback: z
    .object({ surface: askSurface, verdict: z.enum(['up', 'down']), change_n: changeN })
    .strict(),
  look_feedback_sent: z
    .object({
      surface: askSurface,
      reason: z.enum([...ASK_REASONS, 'several', 'none']),
      has_text: z.boolean(),
      action: z.enum(['adjust', 'restyle', 'redraw']),
    })
    .strict(),

  // A piece's page: the sparkle opens the box that styles a draft around the piece (24 Nov).
  piece_style_opened: none,
  // The new-look box: a look is asked for (a piece, or her words), and whether the ask was taken.
  // `piece`: the box on a piece's page.
  prompt_submitted: z
    .object({
      surface: boxSurface,
      intent: z.enum(['piece', 'words']),
      scope: z.enum(['day', 'none']),
      ok: z.boolean(),
    })
    .strict(),
  // The box holds her ask to ask where its pieces come from.

  // The bell's sheet is opened, with how many cards she had not seen.
  bell_opened: z.object({ unseen: z.number().int().min(0).max(50) }).strict(),
  // A card in the bell is tapped through, or dismissed (design "Onboarding notifications").
  bell_card_tapped: z.object({ kind: bellKind }).strict(),
  bell_card_dismissed: z.object({ kind: bellKind }).strict(),
  // Her first digital twin is on file (her close-up given, or a twin drawing), seen by the bell.
  twin_created: none,
  // Home: a step card (O1–O4) is shown.
  home_module_view: z.object({ id: z.enum(HOME_STEPS) }).strict(),
  // Home: Later on a step card.
  home_module_later: z.object({ id: z.enum(HOME_STEPS) }).strict(),
  // Home: a row on the map of steps is tapped.
  home_row_tapped: z.object({ step: z.enum(HOME_STEPS), done: z.boolean() }).strict(),
  // Home O3: one of the wardrobe's bulk routes is taken.
  catalogue_route: z.object({ route: z.enum(['snap', 'receipt']) }).strict(),
  // Home O4: the first look is started from the picked piece.
  first_look_started: z.object({ piece_id: z.uuid() }).strict(),
  // Home: her first look composed from her own pieces is saved (seen on home).
  first_look_saved: none,
  // Home: the wardrobe and first-look steps are both done (seen on home).
  home_activated: none,
  // Home's wardrobe box (PRD 14 Dec 2026). A piece saved is `wardrobe_added`, as from anywhere.
  // `next_unlock` is the stage the box counts towards; `piece_count` her Owned count.
  wardrobe_box_viewed: z
    .object({ piece_count: count, next_unlock: z.enum(WARDROBE_STAGES) })
    .strict(),
  wardrobe_box_add_tapped: z.object({ piece_count: count }).strict(),
  // The Add pieces drawer opens from the box's + or the Wardrobe's.
  add_pieces_drawer_opened: z.object({ source: z.enum(['home_box', 'wardrobe']) }).strict(),
  // The box sees her count cross 5, 15, 30 or 50 between two reads.
  unlock_reached: z.object({ stage: z.enum(WARDROBE_STAGES) }).strict(),
  stylist_preview_tapped: z.object({ piece_count: count }).strict(),
  // The arrow on "Your three looks are ready." opens Suggested.
  liberty_looks_opened: none,
} as const;

export type EventName = keyof typeof EVENTS;
export type EventProps<E extends EventName> = z.input<(typeof EVENTS)[E]>;
// Events without props may omit the argument.
export type PropsArg<E extends EventName> =
  Record<string, never> extends EventProps<E> ? [props?: EventProps<E>] : [props: EventProps<E>];

export type ParsedEvent =
  | { ok: true; event: EventName; properties: Record<string, unknown> }
  | { ok: false; reason: 'unknown_event' | 'invalid_props' };

function isEventName(event: string): event is EventName {
  return Object.hasOwn(EVENTS, event);
}

// Runtime twin of the types, for untyped callers (native bridges, tests, casts).
export function parseEvent(event: string, props: unknown = {}): ParsedEvent {
  if (!isEventName(event)) return { ok: false, reason: 'unknown_event' };
  const parsed = EVENTS[event].safeParse(props);
  if (!parsed.success) return { ok: false, reason: 'invalid_props' };
  return { ok: true, event, properties: parsed.data };
}
