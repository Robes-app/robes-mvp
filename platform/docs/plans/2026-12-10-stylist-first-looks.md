# Stylist first looks: Liberty styles three looks from her capsule (plan, 10 Dec 2026)

**Status: PRs 1–6 live (11 Dec 2026); keep sending and how a piece is worn added 15 Dec (§11).**
Annie's decisions of 10 Dec are in §9 and are folded in throughout.

## 1. The idea

A new member uploads a capsule wardrobe. In the background, Liberty works from an admin workbench.
She reads the member's style (her past looks, the inspiration she has added, her Style DNA), builds
**three looks** from the pieces the member owns (plus any pieces to find in the Shop), and draws each
look on her twin. When she's happy, she sends all three. They land in the member's Lookbook as
**suggestions signed "Suggested by Robes"**: the same card, the same page, Save look, the same
hearts on pieces to find. To the member they look exactly like a set Robes made. The aim is
activation: the member's first look is a great one, made from clothes she already owns, on her own
figure. Getting her to open them is manual outreach (Annie, 10 Dec). The product sends nothing new.

**Nothing new on the member's side (Annie, 10 Dec: no new features, use what we have).** Every
member-facing part already exists. All the new work sits behind `/admin`.

## 2. What already exists (and why this is mostly wiring)

| Need | Already in the platform | Where |
|---|---|---|
| A suggested look in her Lookbook, Save / Delete, "How was this look?" | `status = 'suggested'` looks, `SuggestedTile`, `DraftLook presentation="saved"` | `platform/CLAUDE.md` "A suggestion is a Lookbook card…" |
| Writing looks into an account from the backend | **Seeded drops**: Liberty's Christmas looks, landed per account as `source = 'seed'`, `status = 'suggested'`, with proposals and catalog stills | `packages/db/src/repos/seeds.ts`, `app/src/server/seeds/` |
| Minting a set of three suggestions with her owned pieces + proposals | `suggestedLooks.mintSet(userId, setId, specs)`: drops pieces she no longer owns, claims the frame | `packages/db/src/repos/suggested.ts` |
| Pieces to find, filed to her wishlist exactly as Robes files them | Proposal shape (`key, name, category, color, brand, retailerHint, pricePoint, role, url, picture, wishlisted, wishlistItemId, capture`); `looks.proposals.wish` and `looks.save` | `app/src/server/seeds/index.ts` `landingsOf`, `stored-proposals.ts` |
| Real shop pieces | Shop search (Channel3) behind the `shop` flag; `shopPieces` turns a proposal into a real product (name, brand, price, page, picture) | `app/src/server/shop.ts`, `packages/jobs/src/shop/find.ts`, `style-piece.ts` `shopPieces` |
| Drawing a look on her | `drawSuggestedFrame` + `modelReference`: her twin, else her hand-built cell, else a Robes model; owned pieces sent as numbered photo references | `packages/jobs/src/handlers/look-frame.ts`, `look-render.ts` |
| Robes drafting three ways from her wardrobe | `key_piece` job (style-piece prompt v8: Style DNA, hard nos, palette, place, balance) | `packages/jobs/src/handlers/style-piece.ts` |
| Admin reading her whole account (audited) | `GET /admin/users/:id/records` → `repos.adminReads.userRecords`: pieces, wishlist, **looks with picture, source, wears, last worn**, **style memory with her verdicts**, brief, feedback | `app/src/server/admin.ts`, `packages/db/src/repos/admin-reads.ts` |
| Her inspiration | Onboarding 05 "Saved looks" (*the mirror selfie you loved, or the screenshots you keep going back to*) and the camera's Add a photo: each photo saved as a look, `source = 'capture'`, `look_photo` asset; her style icons and brands on her Style DNA | `mobile/src/features/onboarding/CaptureStep.tsx`, `@robes/copy` `firstRun.looks`, `style-dna.ts` |
| Signing a look "Suggested by Robes" | `ROBES_SOURCES` | `app/src/server/looks-entity.ts` |

What is missing: (a) a place where Liberty's looks sit **before** the member can see them, (b) a
workbench UI with a style panel, (c) running the frame job on her behalf without spending the
member's quota, (d) the send step, (e) a list of members to pick from.

## 3. Rulings

- **S1. Liberty's work-in-progress never sits in `app.looks`.** A suggested look is visible as soon
  as it's written. Every read path (Lookbook, Home, counts, export, the bell) would have to learn a
  "hidden" flag, and one missed path would show a half-built look. Work in progress lives in its own
  table and becomes looks only on Send, in one transaction. This is the seeds pattern: built
  elsewhere, landed whole.
- **S2. Sent looks are suggestions, signed Robes, indistinguishable from a generated set.** New
  `source = 'stylist'`, added to `ROBES_SOURCES`. `looks.source` is free text in the contract
  (`z.string()`), so installed phone builds read it unchanged; only the DB check constraint needs
  the new value. Copy follows the house rule: it's Robes, never a person, never "AI". No in-app
  mention of a stylist (Annie, 10 Dec).
- **S3. A look is named, then saved.** Liberty's name is the look's name (`nameProvisional: false`,
  as with seeds), held to `robesLookName`'s 22 characters in the workbench, so it reads whole on a
  tile.
- **S4. Pieces to find are proposals, shaped byte for byte like the generator's.** One shared
  builder (factor `landingsOf`'s and `specFromWay`'s proposal shaping into `@robes/core/looks`), so
  the heart, Save look's wishlist filing and the save toast behave as they do for Robes. A Shop
  product carries `url` + `picture`; a free-text piece stays "a piece to find". No cap on how many
  per look (Annie, 10 Dec).
- **S5. Her Style DNA still governs.** The workbench shows her hard nos and avoided colours at the
  top and warns (doesn't block) when a shop piece breaks one: a hard no is absolute for Robes, so it
  is for Liberty too. Place/weather comes from her home place, as today's generator reads it.
- **S6. Drawn on her twin, as Robes draws.** `modelReference` unchanged: her twin when she has one,
  else her hand-built cell, else her chosen Robes model (Annie, 10 Dec). A twin is never a
  precondition for sending. Drawing on her twin sends her photos to Gemini, so it waits on
  `photo_analysis` / `ai_processing`, as every draw does. Without the yes, the frame stands on a
  Robes model.
- **S7. Liberty's draws are Robes' cost, not hers.** A drawing from the workbench carries no quota
  of hers; its calls are their own ledger feature (`stylist.frame.image`), so the cost reads apart
  from her own styling's.
- **S8. Liberty chooses who to style.** No readiness threshold (Annie, 10 Dec): the list shows
  every member with pieces, and Liberty picks.
- **S9. Once only.** *Superseded 15 Dec 2026 (§11): a set stays open after a send, and Liberty
  keeps styling and sending in it.* An account gets one stylist set (like `user_seeds`): deleting the three never
  brings them back, and a second set is a deliberate admin act, not a re-run.
- **S10. Her style is read, never changed.** The style panel (§5.3) is read-only: Liberty reads
  her looks, inspiration and Style DNA, and nothing she does there writes to the member's memory,
  Style DNA or looks.

## 4. Data (one platform migration, additive)

```sql
-- Looks Liberty is building for an account, before it can see them.
create table app.stylist_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users (id) on delete cascade,
  status text not null check (status in ('open', 'sent', 'abandoned')),
  claimed_by uuid references app.users (id),        -- the stylist working it
  sent_at timestamptz,
  sent_set_id uuid,                                 -- looks.set_id of what landed
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index stylist_sets_one_open on app.stylist_sets (user_id) where status = 'open';

create table app.stylist_looks (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references app.stylist_sets (id) on delete cascade,
  user_id uuid not null references app.users (id) on delete cascade,
  position smallint not null check (position between 0 and 2),
  name text not null default '' check (char_length(name) <= 22),
  note text check (char_length(note) <= 2000),
  pieces jsonb not null default '[]',               -- [{ pieceId, role }]  her wardrobe only
  proposals jsonb not null default '[]',            -- the generator's proposal shape (S4)
  tags text[] not null default '{}',                -- wear-for, from WEAR_FOR_ALL
  seasons text[] not null default '{}',
  frame_asset_id uuid references app.assets (id),   -- drawn under HER user id
  frame_key text,                                   -- frameKey(pieces, proposals): stale when the rack changes
  render_status text, render_job_id uuid,
  unique (set_id, position)
);

alter table app.looks drop constraint looks_source_check;
alter table app.looks add constraint looks_source_check check (source in
  ('wear','manual','variant','generated','today','travel','capture','seed','stylist'));

alter table app.admin_users drop constraint …;      -- add role 'stylist' (§7)
```

- Both tables key by `user_id` with `on delete cascade`: account deletion takes them. Add both to
  `repos.exports` (an open set is hers too) and to `docs/data-inventory.md`.
- The frame asset is written under **her** id from the start, so on Send it moves over as is: no
  copy, no shared catalog path. (Seeds needed `catalog_base` because one picture served every
  account; these are hers alone.)
- The style panel needs no new table: it reads what she already has (§5.3).

## 5. The flow

```
member uploads pieces ──► /admin/styling: members with pieces   (Liberty picks one, claims it)
                              ▼
                     workbench: her style (looks · inspiration · Style DNA) · her pieces · twin
                     ├─ (later) "Draft with Robes" → key_piece in workbench mode → 3 specs
                     ├─ build / edit 3 racks: her pieces + Shop finds + pieces to find
                     ├─ Draw on her  → stylist_frame job (twin, else Robes model) → frame on the row
                     └─ Send         → one transaction: mintSet(status 'suggested', source 'stylist')
                                        + frames moved + stylist_sets.sent
                              ▼
member: Lookbook › Suggested: three "Suggested by Robes" tiles (manual outreach tells her)
        Save look · Delete · heart a piece to find → wishlist · "How was this look?" → memory
```

### 5.1 The list (`/admin/styling`)
Every member with at least one piece and `ai_processing` given, and no stylist set yet. Columns:
name, pieces, looks, inspiration photos, twin (ready / Robes model / none), signed up, claimed by.
Sortable, newest first. No readiness bar (S8). Claiming writes `stylist_sets(status 'open',
claimed_by)`, which names who started it. An open set is the team's, not one stylist's (Annie,
11 Dec 2026): anyone styling sees it as Open and can work in it.

### 5.2 The workbench (`/admin/styling/:userId`)
Web only (admin is web-only). Three regions:

- **Her style** (§5.3), a header that folds open (Show · Hide), folded at first so the workbench
  is in view (Annie, 11 Dec).
- **Her pieces**: her wardrobe, filterable with the shared `FilterRow` / `@robes/core/filters`,
  pictures via the existing admin `thumb` signing. Wear counts on each tile (from `userRecords`),
  so the pieces she reaches for stand out.
- **Three look columns**, each a rack:
  - **Add from her wardrobe**: click a piece, with a role picker (the `LookRole`s).
  - **Add from the Shop**: Shop search with her currency and sizes (`searchShop`, the same Channel3
    call). A result becomes a proposal with `url` + `picture`, the shape `shopPieces` writes.
  - **Add to wishlist**: name, category, brand, shop link (https), price and notes (Annie, 11 Dec).
    A piece comes in as she adds one (Annie, 11 Dec): **Paste a link**, read as her own pasted link
    is (`link_import` as her job through the isolated fetcher, naming the set; the entry never shows
    in her Inbox), fills the form with the page's name, brand, category, price, link and photo; **Add
    a photo** stores a photo in her account (kind `wishlist`). Both only on her yes to
    `ai_processing`, neither on her quota, each audited (`stylist.wish.*`). The photo rides the piece
    as `stillAssetId` (checked hers in `patchLook`), is drawn on her as a found crop is, and becomes
    the wish's photo when the look is sent.
    It sits on the look as a piece to find; when she saves the look it is filed to her wishlist with
    its link, price and the note (`Proposal.note` → the wish's note).
  - **Add from her wishlist**: becomes a proposal carrying `wishlistItemId`, as mix mode does.
  - Name (22-character counter), one-line note, wear-for tags, seasons.
  - One-of-each check (`oneOfEach` from `@robes/core/looks`): flags two bags, two pairs of shoes.
  - Hard-no / avoided-colour warnings (S5).
  - **Draw on her**: queues the frame and shows it when ready. It goes stale when the rack changes
    (`frameKey`).

- Pieces, wishes, finds and Shop results go to the look being worked in: any tap or focus inside a
  look makes it the one "Adding to" names, a bar that stays in view over her pieces (Annie, 11 Dec).

**Send** takes the looks ticked ("Send this look"), one to three (Annie, 11 Dec), each with a name,
something on its rack (her pieces, pieces to find, or both; Annie, 11 Dec), and a frame that isn't
stale. The others stay on the workbench and
can't follow later (a set goes once).

### 5.3 Her style: past looks and inspiration (read-only, S10)
Built on `repos.adminReads.userRecords`, which already returns most of this, plus two small reads.
Ordered by how much each tells Liberty about her taste:

1. **Her inspiration.** Looks with `source = 'capture'`: the mirror selfies and screenshots she
   added at onboarding 05 or with Add a photo, shown large, as her photograph (`look_photo`), with
   any pieces Robes read from it. Beside them, her **style icons** and **brands** from her Style DNA.
2. **Looks she made and kept.** Saved looks with `source` in `manual`, `wear`, `variant`, with
   their picture, pieces, **wears** and **last worn on**. Most worn first.
3. **What she wore.** Her diary: wears, newest first, each the snapshot of pieces worn. The most
   honest read of her style. The one new read: `adminReads.wears(userId, limit 60)`.
4. **What she said to Robes.** Suggestions she saved vs deleted (a deleted suggestion is soft-deleted:
   the read includes those, labelled *passed*), her "How was this look?" verdicts, and
   Observations she kept vs marked Not me (`memory` with `verdict`, already in `userRecords`).
5. **Her Style DNA as kept.** Style types (`styleTypesOf`), brief, palette and avoided colours, hard
   nos, sizes, home place, gender presentation.

Pictures are signed thumbs, as on the admin user page today. Every open of the panel writes
`audit_log` (§7). Nothing in the panel is copied into the stylist tables: a look Liberty is
inspired by stays hers.

### 5.4 The drawing (`look_render`, target `stylist`)
*As built (PR 3).* Not a new job kind: a new kind would widen the job-status enum installed phone
builds read, while job input never reaches an app. So `look_render` takes a `stylist` target
(`{ stylistLookId, frameKey }`), built only by the workbench, and draws with `drawSuggestedFrame`
and `modelReference` unchanged, its rack from the same `frameRack` a suggestion's frame uses.
- **Claim first, as a suggestion's frame is.** `repos.stylist.claimFrame` keys the drawing by the
  rack (`render_key = frame:<frameKey>`), so an edit made while it draws leaves the picture stale,
  never wrong; `frameJob` records the job, `releaseFrame` gives a claim back when nothing started,
  and a claim older than ten minutes is free.
- **Lands only while it is still wanted**: the rack unchanged, the set open, and (on her twin) a
  twin still on file. The look records what it stood on (`stood_on`, `stood_on_cell`) so the sent
  look carries it.
- **Her yes first**: the job reads her latest `ai_processing` answer and draws nothing without it.
- **Robes' cost (S7)**: the job carries no quota of hers; its calls are their own ledger feature,
  `stylist.frame.image`, which is how the cost is read. No new usage metric.

### 5.5 Send
One transaction in a new `repos.stylist.send(actor, setId)`:
0. Liberty ticks the looks to send: one, two or three (Annie, 11 Dec). Only the ticked looks are
   checked and sent; the others stay on the workbench as the record, and since a set goes once
   (S9) they can't follow later. Each sent row names the look it became (`sent_look_id`).
1. Every ticked look is ready, or Send fails naming each look's needs (`StylistSetNotReady`) and nothing
   is written: a name, something on its rack (her pieces or pieces to find; Annie, 11 Dec), none of her pieces deleted since (a dropped piece
   would leave the picture showing what she no longer has), and a drawing of the rack as it stands.
2. Each look is inserted as `status 'suggested'`, `source 'stylist'`, `nameProvisional: false`,
   with its pieces, proposals, note and seasons, under one new set record (`artifacts`, `idea`,
   `data.source = 'stylist'`). Not through `mintSet`, which writes neither a frame nor a final name.
3. Set each new look's `frame_asset_id` + `frame_key` from its workbench row (the same `frameKey`
   the API computes, so a later edit of hers marks the picture stale as for any look).
3a. Every piece to find on a sent look (a Shop result or one Liberty added) is filed to her
   wishlist as it lands (`fileProposals`, as `looks.save` does, so her Save never files it twice;
   Annie, 11 Dec). Only at Send: a set never sent leaves nothing in her account.
4. Tags as seeds land them (`wear_for`, `source 'inferred'`; a tag she deleted stays deleted).
5. `stylist_sets.status = 'sent'`, `sent_at`, `sent_set_id`; `audit_log` row.

No bell card, push or email. Outreach is manual (Annie, 10 Dec). The workbench shows "Sent" with
the time, so whoever reaches out knows the looks are there.

### 5.6 What Liberty sees afterwards
On the set: which looks were saved / deleted, hearts on pieces to find, and her "How was this
look?" verdicts, all read from her looks and memory as they stand. This is the activation readout
(§8).

## 6. API (all `auth: 'stylist'`, which admits admins and stylists; audited, rate-limited)

| Route | Does |
|---|---|
| `GET /admin/styling/members` | the list (5.1) |
| `POST /admin/styling/:userId/claim` | opens her set |
| `GET /admin/styling/:userId/style` | her style (5.3) |
| `GET /admin/styling/sets/:setId` | workbench read: her pieces, twin state, the three rows |
| `PATCH /admin/styling/looks/:id` | rack, name, note, tags, seasons |
| `POST /admin/styling/looks/:id/frame` | claims the drawing and queues `look_render` (target `stylist`) |
| `GET /admin/styling/sets/:setId/shop` | Shop search in her market and level, as her own search runs (the set names whose; `shop` flag) |
| `POST /admin/styling/sets/:setId/send` | 5.5 |
| `POST /admin/styling/sets/:setId/abandon` | drops the set (frames deleted with it) |
| `POST /admin/styling/looks/:id/draft` | "Draft with Robes" (later, PR 7) |

Contracts in `packages/contracts/src/stylist.ts`. Route tests assert 403 for non-admins (SEC-11)
and that every read writes `audit_log`.

## 7. Access, privacy and safety

- **A `stylist` role**: `admin_users.role` gains `'stylist'`. It reaches only `/admin/styling/*`:
  no flags, costs, users list beyond §5.1, or exports. `admin` reaches it too.
- **Audit**: every read of her account (style panel, workbench) and every send writes `audit_log`
  (actor, user, action), as `userRecords` does today. Her inspiration photos and wears are the most
  personal things Liberty sees, so they are signed for the session only, never downloaded.
- **Disclosure**: no in-app mention for now (Annie, 10 Dec). Outreach is manual, so it's the
  member's first contact with the stylist. Before this leaves the first cohort, check that the
  privacy policy's wording on staff access covers a stylist viewing her photos and twin.
- **Twin consent** (S6) and **Gemini consent**: the list only shows accounts with `ai_processing`;
  the frame job re-checks at run time and falls back to a Robes model.
- **Deletion mid-work**: an account deleted while open cascades its set; Send on a deleted
  account 404s.

## 8. Measuring it

Behind a flag `stylist_looks` (admin-opened in `/admin/flags`). PostHog events, through
`window.__rbPH` / the native analytics wrapper, with no look names or her words: `stylist_set_sent`
(server), then on her side `suggestion_opened`, `look_saved`, `proposal_wished`, filtered by
`source = 'stylist'`. The question to answer: do members who get a stylist set save a look and come
back in week 2 more than those who get a generated set? The Christmas seeds had the same surface,
so they're the comparison.

Ops numbers: time from claim to sent, Liberty's minutes per set, frames drawn per set (cost).

## 9. Decisions (Annie, 10 Dec)

1. **Disclosure**: not now. Outreach to the member is manual; no in-app line, bell, push or email.
2. **Readiness threshold**: none yet. Liberty picks who to style (S8).
3. **No twin yet**: draw on her Robes model (her twin when she has one), as `modelReference` does.
   Send never waits for a twin (S6).
4. **Shop**: no cap on pieces to find per look.
5. **No new features**: use what exists. Pieces to find on looks are the wishlist suggestions; no
   standalone suggested wishes, and nothing new on the member's side.
6. **Added**: Liberty sees her past looks and the inspiration she has added, to gauge her style
   (§5.3).

## 10. PR sequence

| PR | Scope | Tests |
|---|---|---|
| 1 | ☑ Migration (§4), `stylist` role, `repos.stylist` (claim, read, patch, abandon), exports + data inventory | pgTAP: role can't be self-granted; repo scoped by her id; cascade on delete |
| 2 | ☑ Shared proposal builder in `@robes/core/looks` (S4), seeds and style-piece moved onto it | unit: byte-identical proposals for existing callers |
| 3 | ☑ The drawing: `look_render` target `stylist` (reuses `drawSuggestedFrame`, shared `frameRack`), claim · job · release on `repos.stylist`, `stylistFrames` for the worker, `stylist.frame.image` ledger feature, her `ai_processing` yes | handler tests with the fake provider: twin vs Robes model, consent off, superseded, failure |
| 4 | ☑ Staff routes (§6, `auth: 'stylist'`: admins and stylists) + contracts (`contracts/src/stylist.ts`); the style read is `repos.stylist.style` (her diary and passed suggestions included), the bench `repos.stylist.bench` | route tests: 403s, audit rows, rate limits; style read returns only her rows |
| 5 | ☑ List, style panel and workbench UI (`/admin/styling`; a stylist's /admin shows Styling alone, every other admin page still `requireAdmin`) | Playwright: claim → read her style → build three → draw (fake) → send |
| 6 | ☑ Send: `repos.stylist.send` in one transaction (its own insert, not `mintSet`: it lands a drawn frame, Liberty's name and tags, which `mintSet` never writes), a set record per send, `'stylist'` in `ROBES_SOURCES`, ↻ refused on a stylist's look (no brief to restyle from); the workbench's Send names what a look still needs | repo: not-ready reasons, deleted piece and tag, once, audit, her picture's key matches her look's; server: 400/409 mapping; unit: `sendNeeds` |
| 7 | "Draft with Robes" (`key_piece` in workbench mode): admin tooling, for when volume needs it | handler test: writes rows, never `looks` |
| 8 | Flag on for Liberty, analytics events, admin readout (5.6) | |

PRs 1–6 are the shippable core. PR 7 is optional and comes later. Members see no new screens: the
Lookbook's Suggested tab already carries the looks on web and native.

## 11. After the first sends (15 Dec 2026)

- **Keep sending (Annie).** Liberty sent Annie one look and the set locked. A send no longer closes
  a set: `repos.stylist.send` lands the ticked looks and leaves the set `open` with `sent_at` as the
  last send (each send its own set record, `set_index` its place in that send). A look sent stays on
  the workbench as the record and can't be changed, drawn or sent again (`StylistSetClosed`); the
  rest can be sent later, and **Add a look** (`POST /admin/styling/sets/:setId/looks`,
  `repos.stylist.addLook`) adds another, thirty at most (`StylistSetFull`). The members list keeps a
  member styled before, and the Sent list is every set with a send. Migration
  `20261215120000_stylist_keep_sending` reopened the sets already sent.
- **How a piece is worn (Liberty).** Each row on a workbench look has a line for how it is worn
  ("untucked", "jumper over the shoulders"), stored as `stylist_looks.styling` keyed as
  `looks.styling` is (her piece's id or a piece to find's key; a row taken off takes its note). It is
  part of the drawing's key, so a note changed leaves the drawing stale; the drawing says it last on
  the piece's garment line (style-piece v17 `withWorn`, avatar v10's words); Send copies it to the
  look she gets, so her redraws keep it. Style-piece v17 also makes a suggestion's frame follow
  `looks.styling`, which it keyed but never said.
