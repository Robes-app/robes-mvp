# Robes Platform — API Contract Spec

Status: **normative** for conventions (§1–§4); the endpoint catalogue (§5) is the build target, refined per milestone plan.
Legacy behaviour for every capability: `reference/legacy-api-and-ai.md` (per-route request/response, prompts, business rules, defects).

---

## 1. Shape

- Base path `/api/v1`, served by Next.js route handlers in `platform/app/src/app/api/v1/**/route.ts`.
- Every handler is created with `route()` from `packages/api`:

```ts
export const POST = route({
  auth: 'user',                                   // 'user' | 'admin' | 'stylist' | 'public' (public requires listing in §3)
  input: GenerateLooksInput,                      // zod; body for POST/PATCH, query for GET
  output: JobAccepted,                            // zod; response validated in dev/test, typed always
  rateLimit: { key: 'looks.generate', limit: 10, window: '1m' },
  quota: { metric: 'generation.image', cost: 3 }, // checked + consumed atomically with job creation
  flag: 'looks.generate',                         // feature flag / kill switch
  handler: async ({ input, user, ctx }) => { ... },
});
```

- The contract (input/output schemas + method + path + auth) lives in `packages/contracts/src/<domain>.ts` so `packages/api-client` (web + native) is generated from the same source. An OpenAPI 3.1 document is generated at build (`pnpm --filter @robes/contracts openapi`) and published at `/api/v1/openapi.json` in non-production.

## 2. Conventions

| Topic | Rule |
|---|---|
| Auth | `Authorization: Bearer <supabase access token>` (native) **or** Supabase SSR cookies (web). Verified with `getClaims()` against JWKS. `user.id` from claims only. |
| Errors | `{ error: { code: string, message: string, details?: unknown, requestId: string } }`. Codes: `unauthenticated` 401, `forbidden` 403, `not_found` 404, `invalid_input` 400, `conflict` 409, `payload_too_large` 413, `rate_limited` 429 (+ `Retry-After`), `quota_exceeded` 429 (+ `resetAt`), `upgrade_required` 426, `capacity` 503, `disabled` 503 (kill switch), `internal` 500. Message text comes from `packages/copy` (product voice), never upstream errors. |
| Idempotency | All POSTs that create or spend accept `Idempotency-Key` header (UUID). Stored in Upstash 24 h and on `generation_jobs.idempotency_key`; replay returns the original response. Clients always send one (the api-client does it automatically). |
| Jobs | Long work returns `202 { jobId, status: 'queued' }`. Progress streams as Server-Sent Events from `GET /api/v1/jobs/:id/events` (a full job snapshot on connect and on each change; the stream ends when the job is terminal or after 5 min, and clients reconnect). One-off status via `GET /api/v1/jobs/:id`; never poll it. Cancellation `POST /api/v1/jobs/:id/cancel`. |
| Pagination | Cursor-based: `?cursor=<opaque>&limit=≤100` → `{ items, nextCursor }`. |
| Sync | `GET /api/v1/sync?since=<cursor>` returns changed rows (incl. tombstones) across user-content tables for offline caches (native). |
| Versioning | Additive changes only within v1; a change an installed app can't handle is a two-step change under ADR-022, never a `/api/v2`. Native sends `X-Robes-App-Version`; below the minimum app version the server answers `426 upgrade_required`. Rules: `platform/CLAUDE.md` → Releases and compatibility. |
| Limits | JSON body ≤ 32 KB (SEC-32). No binary in JSON. Strings capped in schemas. |
| Headers | `X-Request-Id` echoed; `traceparent` propagated. |
| Caching | User data: `Cache-Control: private, no-store`. Public share snapshots: `s-maxage=300, stale-while-revalidate=86400`. |

## 3. Public routes (the complete list)

| Route | Protection |
|---|---|
| `GET /api/v1/health` | returns `{ ok: true }` only |
| `GET /api/v1/public/auth-providers` (built) | returns `{ apple, google }` booleans from env only, so native sign-in shows the web's buttons (F5); 60/min per IP |
| `GET /api/v1/public/app-versions` (built) | returns `{ minimum, latest }` from `app/src/server/app-versions.ts` (ADR-022), so the phone knows at launch whether it must or may update; 60/min per IP |
| `GET /.well-known/apple-app-site-association`, `GET /.well-known/assetlinks.json` (built) | universal-link files for Apple's CDN and Google's verifier (N4); built from env only (`APPLE_TEAM_ID` + `APPLE_APP_BUNDLE_ID`, `ANDROID_APP_PACKAGE` + `ANDROID_CERT_SHA256`; unset → a valid file listing no app); paths from `@robes/core/app-links` (an explicit list of the screens the app has, `/` exactly plus e.g. `/look/*`, `/plan/*`; never a catch-all, never `/api`, `/auth`, `/share`, `/legal`, `/unsubscribe`, `/waitlist`, `/admin`, `/dev`); `application/json`; 60/min per IP |
| `POST /api/v1/public/waitlist` (built) | Turnstile + 5/hour per IP + `signups` kill switch; insert-only (an existing contact is never changed) and the same 202 either way; double opt-in via the `/waitlist/confirm?t=` page (HMAC, purpose-bound token, button confirms) |
| `GET /api/v1/public/shares/:token` (built) | 128-bit token; whitelisted snapshot projected through `SharedLook`; images signed ≤2 h; IP rate limit |
| Page `/share/[token]` with a 10-character legacy token (built; `/board/:id` redirects here) | Only a migrated row with `legacy_token = true`, not revoked, not past its 180-day expiry; text-only whitelisted snapshot (title, ways, piece names, never images or ids); 30/min per IP (`public.legacy-shares`), over the limit reads as not found. No API route: the JSON endpoint above accepts 128-bit tokens only. |
| `POST /api/v1/shares/:token/report` | Turnstile + IP rate limit |
| `POST /api/v1/public/unsub/:token` (built) | HMAC token naming one user + one preference (RFC 8058 one-click, form or JSON body); IP rate limit. The `/unsubscribe?t=` page confirms before acting. |
| `POST /api/v1/webhooks/resend-inbound` | Svix signature (no shared-secret query param) |
| `POST /api/v1/webhooks/revenuecat` (M8) | Authorization header secret |

Anything else without `auth: 'user' | 'admin' | 'stylist'` fails the route-manifest test (SEC-01).

## 4. Generation contract

Request bodies carry **intent and ids only** (SEC-16). Example:

```ts
GenerateLooksInput = z.object({
  anchor: z.discriminatedUnion('type', [
    z.object({ type: z.literal('piece'), pieceId: z.string().uuid() }),
    z.object({ type: z.literal('upload'), assetId: z.string().uuid() }),     // photo already uploaded via /uploads
    z.object({ type: z.literal('text'), text: z.string().trim().min(2).max(300) }),
    z.object({ type: z.literal('link'), url: z.string().url().max(2048) }),  // resolved by fetch worker
  ]),
  occasion: z.string().max(120).optional(),
  lockedPieceIds: z.array(z.string().uuid()).max(6).default([]),
  imageMode: z.enum(['hero_only', 'all']).default('hero_only'),               // lazy images
});
```

The worker loads profile, `style_profiles`, wardrobe, entitlements, weather (from `profiles.home_*` or a stored trip) from the DB. Output stages persisted on the job: `text` (validated JSON matching the feature's output schema) → `images[]` (asset ids as they land). The artifact is created by the worker on success; the client never posts generated content back (closes legacy `POST /api/look`).

## 5. Endpoint catalogue

Legacy route → new endpoint. "Job" = returns 202 + job.

### Identity & profile
| New | Legacy | Notes |
|---|---|---|
| `GET /me` | client REST `profiles` | profile + style summary + entitlements + flags |
| `PATCH /me` | client REST PATCH `profiles` | only user-writable fields; a typed `homeCity` that differs clears `home_lat`/`home_lon` |
| `POST /me/location` `{ lat, lon }` → `{ ok }` (10/h/user) | browser geolocation + Nominatim in the client (`dashboard-personalize.js`) | her device position, sent only after she allowed it: rounded to 2 decimals (~1 km), named server-side by Nominatim (rounded coords only, no user id), written to `home_lat`/`home_lon`/`home_city`; an unnamed place keeps her city |
| `PUT /me/style/palette` (Your colours and Your prints: avoid · love per family, shade and print) | Settings `style_dna.palette` |
| `GET /me/features` | `_RB_TRIP_HIDDEN`, `?trip=on` | the flagged doors clients show (`trips`, `homeDiary`); flags stay server-side |
| `GET /me/notifications` · `POST /me/notifications/dismiss` `{ key }` or `{ all: true }` | home's receipts strip and the 7-day nudges mail | the bell (plan 2026-11-02): receipts to review and the last week's unlogged days, computed per read; a dismissed key is kept in `user_ui_state.dismissed` for 30 days |
| `POST /me/onboarding/complete` | client writes `onboarded_at` | server sets; draws her wearer's five Robes models if nobody has yet. With `firstRun` (the first-run flow's version) also records the version she finished and clears her step; an account onboarded before finishes again without its answers changing |
| `PATCH /me/onboarding` `{ step?, skipped?, identity?, styles?, brands? }` → `{ ok }` (60/min/user) | — | the first-run flow as she goes (onboarding PRD, 17 Nov; the digital twin step dropped 18 Nov, a saved `twin` step resumes on `outfit`): her step and the capture steps she skipped; on Brands her answers, which replace the profile's. Never sets `onboarded_at`. Answers with an identity start her wearer's Robes models |
| `DELETE /me/model/twin?source=` → `Model` (10/min/user) | — | deletes her digital twin: every close-up and full-length photo, every twin drawn, the colour and silhouette reads, her season, her measurements (not her age band) and model picks; records `photo_analysis` withdrawn; Robes' pictures of her looks drawn on her twin go (redrawn on a Robes model when opened), her looks stay. What it cleared is archived for 30 days (`app.twin_archives`) so it can be put back at her ask (`twin:restore`); the files go with the hourly `stale-uploads` task once those 30 days are up |
| `GET/PATCH /me/preferences` | notification_prefs, avatar_prefs, localStorage state | incl. `user_ui_state` |
| `POST /me/push-tokens`, `DELETE /me/push-tokens/:id` | — | native |
| `POST /me/client-errors` `{ where, name, message, appVersion, analytics }` → `{ ok }` (30/min/user) | — | native: a failure the app met, written to the server log (`client_error`, URLs' queries stripped, no user id); nothing stored |
| `POST /me/deletion` · `GET /me/deletion` | — | SEC-80 |
| `POST /me/export` | — | SEC-81 |
| `GET/POST /me/consents` | — | SEC-84; append-only, latest answer per kind wins; withdrawing analytics also withdraws replay |

### Uploads & media
| New | Legacy |
|---|---|
| `POST /uploads` `{ kind, contentType, bytes ≤ 20 MB }` → `201 { assetId, upload: { method: 'PUT', url, headers, expiresAt } }` (flag `uploads`, quota `upload.image` 1, 30/min). The PUT is signed for that exact key, type and length for 5 min. `403 forbidden` `{ reason: 'consent_required', consent }` before her yes: `photo_analysis` for `headshot`/`full_length`, `ai_processing` for every other kind (App Store 5.1.2(i)); phone builds below 0.10.0 never ask and are not refused | `/api/wardrobe/upload` (base64 proxy) |
| `POST /uploads/:id/complete` → `Asset` (owner only). `409 conflict` until the object exists; dev renders in-process, deployed envs rely on the S3 event → `RenditionFn` | — |
| `DELETE /uploads/:id` → `{ ok: true }` (60/min, no flag). D20: discards a `look_photo` she uploaded in image mode and dropped before Update look. It leaves every read at once (marked deleted); the hourly `stale-uploads` maintenance task deletes its original, renditions and row (the API's IAM user holds no S3 delete), and also the ones never discarded once 24 h old. `409 conflict` `{ reason: 'upload_in_use' }` while anything holds it (a look's stack or photograph, a crop, a job, any `*_asset_id` column); `404` for anyone else's, another kind, or one already gone | — |
| `POST /uploads/:id/lift` `{ bytes ≤ 6 MB }` → `201 { upload: { method: 'PUT', url, headers, expiresAt } }` (flag `uploads`, 30/min, no quota: it rides the upload). What her iPhone lifted out of a `wardrobe` photo it just uploaded: one PNG beside the original (`uploads/{userId}/{assetId}/lift`), sent before `POST /wardrobe/photo-reads`, which then asks for each piece not worn on a person to be cut out as its crop renders. `404` for anyone else's upload or another kind. Without one every piece keeps its rectangle | — |
| `GET /assets/:id` → `Asset` `{ status, width, height, blurhash, master, renditions[{ width, avif, webp }] }`, URLs signed for the caller (day-stable); 404 for anyone else | — |
| `POST /media/session` → web: sets CloudFront signed cookies for `/media/{userId}/*` (12 h) → `{ mode: 'cookies', expiresAt }`; local: `{ mode: 'local' }`. Native uses the signed URLs from `/assets/:id` | — |

### Wardrobe
| New | Legacy |
|---|---|
| `GET /wardrobe/items` (filters: `category`, `seasons[]` with `year_round` for the untagged, `colourFamilies[]`, `wearFor[]`, `brand`; `seasonBand`/`colourFamily` kept for installed builds) · `POST` · `PATCH /:id` (incl. `colourShade` / `colourExtra` / `print` / `material`) · `DELETE /:id` (soft, undoable) · `POST /:id/restore` | client REST `wardrobe_items` |
| `POST /wardrobe/items/batch` (N uploaded assets → N draft items + analyse jobs) | — (new: batch capture) |
| `POST /wardrobe/items/:id/photo` `{ assetId }` → `Piece` (Change photo: her uploaded `wardrobe` asset replaces the piece's photograph; no re-read, her fields stay; 404 for an asset or piece that isn't hers; 60/min) | `/api/wardrobe/upload` + client `PATCH wardrobe_items.image_url` |
| `POST /wardrobe/items/:id/rotate` `{ degrees: 90 \| 180 \| 270 }` → `{ assetId }` (Rotate: her photograph turned clockwise, cutout too. The API may not touch media/, so it reads the photo through her signed delivery and puts it in uploads/ beside a turn request; RenditionFn turns and renders it, and the piece takes it once ready (`adoptTurned`, only while it still shows the photo turned). The client waits for the piece to show `assetId`. No re-read, her fields stay; 404 for a piece that isn't hers or has no photograph of her own; 30/min) | — |
| `PATCH /wardrobe/items/:id` also takes `detail` (≤ 60 chars, letters, digits and light punctuation; `null` or `''` clears): her words for the piece's one defining detail. `Piece.detail` is Robes' read of it (`wardrobe-analyse` v6) until she answers, and no read writes over her answer. `Piece.image.cutout` is the signed address of the piece cut out of its photograph, where one was made | — |
| `POST /wardrobe/photo-reads` (one photo → `wardrobe_pieces` job: every piece, its box, crop and match) · `POST /:id/file` (each answered piece filed once, with her edits on any field; `to: 'wardrobe' \| 'wishlist'`, default wardrobe — a wishlist filing takes `add`/`skip` only and is idempotent on the crop) · `POST /:id/pieces` `{ index, edits? }` → `Piece` (Capture 1c.8: one piece of the read filed once with her edits, the rest untouched; 60/min) · `GET /:id/crops` → `{ crops: [{ index, image }] }` (each piece's crop signed for her, `pending` until it renders; 120/min. The capture rack polls it for found rows a saved look holds only until Update look) · `POST /:id/look` (new pieces filed, then a look with the photo as its record, optional wear; kept for phone builds from before 10 Nov 2026) | `POST /api/wardrobe/pieces` + client writes |
| `GET /wardrobe/summary` (takes the same filters; piece counts per category under them for the chips, the unfiltered `total` for the dock badge, her brands and wear-for tags) | — |
| `GET /wardrobe/box` (the Wardrobe's box: every piece she owns, and whether Liberty's three looks are being styled, waiting as suggestions, or all saved or deleted) | — |
| `POST /wardrobe/analyse` Job | `/api/wardrobe/analyse` |
| `POST /wardrobe/import-link` Job (fetch worker) | `/api/wardrobe/read-url` |
| `GET /wardrobe/taxonomy` | `/api/wardrobe/taxonomy` |
| `GET/POST/PATCH/DELETE /wishlist/items[...]` · `POST /wishlist/items/:id/promote` | client REST `wishlist_items` |
| `GET /inbox?state=inbox\|added\|discarded` (forwarded receipts only, with the pieces in that state — the Receipts' tabs, PRD rev 3 §7.5; `count` = the pieces waiting, `counts` per state) · `GET /inbox/:id` (one held entry of any source — Review opens a pasted link here; 404 once decided or for anyone else) · `POST /inbox/:id/decide` (each piece decided on its own: the chosen ones file or discard, the rest keep waiting, the row settles once none does; a piece files with its size, category, colour and its read photo). Each line carries `size` and `image` (its product photo, signed like a piece's, once the isolated fetcher has stored and Robes has read it; never the shop's URL) · `GET /me/inbox-address` | `wardrobe_inbox` + `/api/inbox/receipt` |
| `GET /tags` → `{ items: [{ id, label, isSeed, createdAt, looks, pieces }] }` (her one tag list, shared by looks and pieces: the eight defaults, seeded per account, and any she typed; `looks`/`pieces` count what carries each; 240/min) · `DELETE /tags/:id` (the tag leaves her list and comes off every look and piece; 404 for one that isn't hers; 120/min). A tag is made by setting it on a look (`PATCH /looks/:id` `tags`) or a piece (`wearFor`) | client REST `tags`, `tag_pieces` |

### Styling engines (all Jobs)
| New | Legacy |
|---|---|
| All of this row, `/looks/:id/ask`, `/looks/:id/restyle`, `/today/generate` and `/travel/plan` answer `403 forbidden` `{ reason: 'consent_required', consent: 'ai_processing' }` before her yes (phone builds below 1.0.0 never ask and are not refused). `POST /looks/generate` (key-piece styling: three suggestions on the deck) · `POST /looks/prompt` (a new look in her words: three suggestions on the deck, or with `draft: true` — the diary's prompt box, plan 2026-11-03 — ONE draft for the day, in the diary's slot) · `POST /looks/:id/restyle` `{ note? }` (↻ one suggestion; Dress it again on a draft Robes made, `note` = what's not right with it) | `/api/style` (dress-me intent, `refine` + `wayIndex`) |
| `POST /looks/:id/ask` (the look prompt; the edit is the job's output; `balance` is the Shop toggle — `owned` keeps the answer to her wardrobe, `mix` lets it reach for her wishlist and new pieces, plan 2026-11-09 R1) | `/api/look/ask` (supersedes `/api/look/refine`) |
| `POST /looks/:id/frame` `{ note? }` (Robes' frame for the rack as it stands: first open, or re-dressed after an edit; `note` is her picture note, D21, written first and drawn at once; like `/looks/:id/render`, `/looks/ideas/:id/frames/:idx` and `/today/looks/:id/items/:idx/render`, `403 consent_required` before her yes to Google Gemini) | `/api/avatar/render` frame mode |
| `POST /today/generate` (daily look; also produced by overnight batch) | `/api/daily` |
| `POST /travel/plan` · `POST /travel/:id/looks` · `POST /travel/:id/days/:day/restyle` | `/api/travel`, `/api/travel/looks` |
| `POST /moodboards/generate` (**deferred**: moodboards are flagged off in legacy, `_RB_MB_HIDDEN`; build only if product revives them) | `/api/moodboard` |
| `POST /looks/:id/alternates` · `POST /looks/:id/note` · `POST /looks/:id/render` | `/api/alternates`, `/api/lookbuild/note`, `/api/lookbuild/images` |
| `POST /intent` (fast path, ≤5 s, no job) | `/api/intent` |
| `POST /style/analyse` (colour + silhouette from own photos) | `/api/stylenotes/analyse` |
| `POST /style/try-on` (own photo only, SEC-22) | `/api/stylenotes/tryon` |
| `POST /avatar/render` · `GET /avatar/cells/:key` | `/api/avatar/render`, `/api/avatar/cell` |
| `GET /jobs/:id` · `GET /jobs/:id/events` (SSE) · `POST /jobs/:id/cancel` · `POST /jobs/:id/images/:idx` (generate a deferred image) · `POST /jobs/fake` (flag `jobs.fake`; platform smoke test) | `/api/images/:jobId` polling |

### Looks, artifacts, planning
| New | Legacy |
|---|---|
| `GET/POST/PATCH/DELETE /looks[...]` (`?status=saved\|suggested\|draft`, `&anchorPieceId=`) · `POST /looks/:id/save` `{ name?, date? }` (suggested/draft → saved; with `date` it is pinned to that day in the same act; every proposal not yet on her wishlist is filed there in the same transaction and names its wish, plan 2026-11-09 R1) · `POST /looks/:id/proposals/:key/wish` (the heart on one piece to find: filed to her wishlist as save files it — photo, price, shop link — and marked on the look in any state; already filed changes nothing) · `GET /looks/sets/:id` (the keep-or-pass deck) | client REST `looks` (+ `status`, `anchor_piece_id`, `set_id`, `styling`), `look_pieces`; the drafts park `rb_lk_draft__<uid>` |
| `POST /looks/:id/wears` · `DELETE /wears/:id` | client REST `wears` |
| `POST /looks/:id/images` `{ assetId }` (a photograph joins the stack, D13) · `DELETE /looks/:id/images/:imageId` · `POST /looks/:id/images/cover` `{ imageId \| null }` (her photograph, or Robes' picture, leads) · `POST /looks/:id/images/robes` `{ hidden }` (Robes' picture hidden or shown, D19; 409 `look_needs_image` when no image would remain) · `POST /looks/:id/photo` (kept: the new photograph joins and leads) | legacy's single look photo |
| `GET /artifacts?type=` · `GET /artifacts/:id` · `PATCH /artifacts/:id` (title, packed/pins state) · `DELETE` (soft) | client REST `lookbook_items` + localStorage merge |
| `GET /plan?from=&to=` · `PUT /plan/days/:date/name` | client REST `planned_days` + client sweeps (legacy `day` rows for a named day) |
| `GET /plan/days/:date` → `{ today, home, day }` (the Diary's day card: Home's day for any date, its weather while the forecast reaches it) · `PUT /plan/days/:date/ootd` `{ entryId }` → the day's entries in order (`position` 0 leads home) · `PUT /plan/days/:date/place` `{ place \| null }` (where she is that day; the diary's weather follows it) · `GET /places?q=&date=` (30/min; cities from Open-Meteo's geocoder with the day's range at each) | — (the OOTD diary home, plan 2026-11-02) |
| `GET /shop/search?q=` → `{ items }` (the Shop's search, look prompt PRD H; flag `shop`, 20/min; up to 30 pieces to buy from the Channel3 catalogue, each `{ id, name, brand, category, price, currency, retailer, url, image }`. Her market comes from her profile's currency (EUR, GBP, AUD, USD, CAD) and, for the euro, her timezone; every piece is at or under the ceiling her investment level sets for its category (`@robes/core/shop` `priceCeiling`; no level reads as the second band); pieces from the brands she named lead when they are on topic. What Robes may earn is never a ranking input. The catalogue's record of each piece shown is kept an hour per market (`app.shop_products`: no user id, not her words; 10 Dec 2026); 503 `disabled` without `CHANNEL3_API_KEY`, 503 `capacity` when the catalogue fails; the styling jobs use the same catalogue: with Shop on, a new piece in `looks.prompt`'s look or a `looks.ask` answer comes back as a real piece, its proposal carrying `url`) · `GET /shop/products/:id` → one such piece (its page, Shop tab design 2 Dec: read again from the catalogue by id in her market, so the price and link are today's, or the record read within the hour when the catalogue doesn't answer; 404 when the catalogue no longer holds it there or it is above her ceiling; flag `shop`, 60/min) · `POST /shop/wishes` `{ productId }` → `Wish` (201; the heart on a Shop piece: the server files it to her wishlist from the catalogue's record of it read within the hour (her search, or its page), else read again by id, with its category, brand, price, shop link and picture; filed once: while a wish of that piece is on her list the same wish answers, so the route is idempotent and the client retries it on a lost answer or a 503 (`wishlist_items.shop_product_id`, 10 Dec 2026); 503 `capacity` when the catalogue fails and Robes has no fresh record; 404 when the catalogue no longer holds it in her market or it is above her ceiling; flag `shop`, 60/min) | — (new: the legacy app invented pieces to find and had no product source) |
| `GET /today` carries `diary` — ten days back and ahead, each with her name for the day, her place, the day's weather, every look in order and `draft` (the look Robes is making or made for the day from the prompt box, with its job while it runs; plan 2026-11-03) | the home week strip (7 days ahead) |

### Sharing
| New | Legacy |
|---|---|
| `POST /shares` `{ subjectType, subjectId }` → `{ token, url }` | client-minted `share_id` + `is_public` |
| `DELETE /shares/:token` (unshare) | — |
| `GET /shares/:token` (public) · page `/share/[token]` (RSC, OG image) | `/board/:shareId`, `/look/:id`, `/api/look/:id` |

### Feedback, notifications, growth
| New | Legacy |
|---|---|
| `POST /feedback` | `/api/feedback` (Airtable) |
| `POST /waitlist` (public) | `/api/waitlist`, `/api/instagram` |
| `GET/POST /email/unsubscribe` (public) | `/api/notify/unsub` |
| scheduler → `notify` queue (no HTTP) | in-process `notifyTick` |
| `POST /webhooks/resend-inbound` (public, signed) | `/api/inbox/receipt` |

### Admin (`auth: 'admin'`, every call writes `audit_log`)
| New | Legacy |
|---|---|
| `GET /admin/users` · `GET /admin/users/:id` · `GET /admin/users/:id/records` · `POST /admin/users/:id/test-push` (a notify push to her phones, sent by the notify tick) · `GET /admin/generations/:id` (one call, prompt included) · `GET /admin/feedback` · `GET /admin/artifacts/:id` · `GET /admin/costs` · `GET /admin/metrics` (new: aggregates only) · `PATCH /admin/flags/:key` · `POST /admin/users/:id/entitlements` | `admin.html` direct REST under `is_admin()` policies, `admin_user_overview` RPC |

### Styling workbench (`auth: 'stylist'`: admins and stylists; every call writes `audit_log`)
Plan 2026-12-10-stylist-first-looks §6. A stylist reaches these and no other admin route; the repository (`repos.stylist`) re-checks the role on every call. A member's id in a path names whose account is read, and the set or look row names it everywhere else.
| Route | Does |
|---|---|
| `GET /admin/styling/members` | members with a piece and a yes to `ai_processing`; who holds an open set |
| `GET /admin/styling/sent` | the sets with a look sent, newest send first: whose, when last, by whom, the looks sent and how many she has saved or let go; each opens its workbench |
| `POST /admin/styling/:userId/claim` | opens her set of three looks, or the open one anyone in styling started |
| `GET /admin/styling/:userId/style` | her style, read-only: inspiration, looks she kept with wears, her diary, suggestions saved or passed, verdicts, brief, Style DNA |
| `GET /admin/styling/sets/:setId` | the workbench: its looks (sent ones as the record) with their drawings (stale once the rack changes), her pieces with wears, her wishlist, her model |
| `GET /admin/styling/sets/:setId/shop` | the Shop as her own search runs (her market, level, brands); `shop` flag |
| `POST /admin/styling/sets/:setId/send` | `{ lookIds }`: lands the looks ticked, one to three, in her Suggested, signed Robes (`source 'stylist'`), as often as she likes, the set staying open; 400 names each ticked look's needs (a name, her pieces, something on the rack, none of her pieces deleted, a drawing of the rack as it stands); every piece to find on a sent look is filed to her wishlist; 404 for a look not on the set, 409 for a look sent already or a set stood down; 10/min |
| `POST /admin/styling/sets/:setId/photos` | Add to wishlist by photo: a presigned PUT for a photo stored in her account (kind `wishlist`), on her yes to `ai_processing` (403 `consent_required`), no quota of hers; `uploads` flag |
| `POST /admin/styling/sets/:setId/photos/:assetId/complete`, `GET …/photos/:assetId` | that photo after its PUT (409 until the bytes are in storage), then while it renders; her `wishlist` or `receipt` photos only |
| `POST /admin/styling/sets/:setId/links` | Add to wishlist by pasted link: `link_import` as her job through the isolated fetcher (SEC-40), naming the set, on her yes to `ai_processing`, no quota of hers; the entry it makes never shows in her Inbox; `imports.link` flag, 30/h |
| `GET /admin/styling/sets/:setId/links/:jobId` | what the page said of the piece (name, brand, category, price, link, its photo once stored), for this set's links only |
| `POST /admin/styling/sets/:setId/looks` | adds an empty look to an open set (thirty at most, 409 past it) |
| `POST /admin/styling/sets/:setId/abandon` | stands an open set down |
| `PATCH /admin/styling/looks/:id` | rack, how each piece is worn (`styling`, 120 a piece), name (22), note, tags, seasons; 409 on a look sent; her pieces, wishes and photos (`stillAssetId`, her `wishlist` or `receipt` photos) only (400 names the rest) |
| `POST /admin/styling/looks/:id/frame` | draws the look on her (`look_render`, target `stylist`): her job, no quota of hers, 10/min |
