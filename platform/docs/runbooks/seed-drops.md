# Seeded drops: Liberty's suggested looks

A seeded drop is a set of looks Liberty styles that lands in every account's Lookbook, under
Suggested, signed "Suggested by Robes". Each look is one photograph and the pieces in it, each piece
with its shop link. A member saves the looks she likes. The pieces she doesn't own go to her
wishlist with their links. A drop runs between two dates. The day after the last date (in her own
calendar), the looks she has not saved leave her Lookbook. The looks she saved stay.

The Suggested tab has no header for a drop (Annie, 16 Dec 2026). The cards speak for themselves.

The code: the drop's file `app/src/server/seeds/<seed-id>.ts` (generated, never edited by hand), the
list of every drop in `app/src/server/seeds/index.ts` (`DROPS`), and the builder
`packages/jobs/scripts/build-seed-drop.ts`.

## Part 1: Liberty (no code)

1. **Copy the template.** Make a Google Sheet with three tabs from `seed-drop-template/`:
   `drop`, `looks` and `pieces`. Keep the header row of each as it is. The column order doesn't
   matter, and extra columns (for example `avatar`) are kept as notes and ignored by the build.
2. **`drop` tab (one row).**
   - `seed_id`: a short name for the drop, lowercase with hyphens, e.g. `jan-2027`. It is never
     shown to members. Each drop needs a new one.
   - `live_from`, `live_until`: the first and last day it shows, as `YYYY-MM-DD`.
3. **`looks` tab (one row per look).**
   - `order`: 1, 2, 3… the order of the grid.
   - `look_id`: the seed id's prefix and a number: `jan-01` … `jan-10`.
   - `avatar`: which of the Robes models (avatars) the look is for. A note for the team; see
     "One look per avatar" below.
   - `caption`: the look's name, as members see it on the tile. **22 characters or fewer**, or the
     tile cuts it ("Graphic tee with silv…"). The build warns about any longer one.
   - `tag`: one of Everyday, Work, Weekend, Evening, Occasion, Travel, Active, Lounge (`party` and
     `day` still work, as Occasion and Everyday).
   - `seasons`: All year, Autumn & winter, Winter, Autumn, Spring & summer, Spring, Summer.
   - `image`: the look's photograph's file name, e.g. `jan-01.jpg`.
4. **`pieces` tab (one row per piece, up to six per look; leave unused rows blank).**
   - `look_id` and `position` (1–6) are already filled in.
   - `category`: Tops, Knitwear, Bottoms, Dresses, Outerwear, Tailoring & suiting, Shoes, Bags,
     Accessories, Jewellery.
   - `product_url_uk` and/or `product_url_ie`: **paste the product link.** A UK account is sent to
     the UK link and every other account to the Irish one. Each falls back to the other, so one link
     is enough. Paste the plain product page, without tracking (`utm_…`, `gclid`).
   - That's all a piece needs. The build reads each link for the piece's name, brand, price (£
     from the UK page, € from the Irish page) and photo, as Robes does when a member pastes one.
   - `name`, `brand`, `price_gbp`, `price_eur`, `image`: **leave blank** unless the page gets
     something wrong or can't be read. Anything typed here wins over the page.
5. **Photographs.** Put every look photograph (`jan-01.jpg` …) in one Drive folder with the
   sheet. Only add a piece's photo (and its file name in `image`) when the build reports that the
   shop's photo couldn't be read.
6. **Hand over.** Download each tab as CSV (File › Download › CSV) into the folder as `drop.csv`,
   `looks.csv` and `pieces.csv`, and share the folder with Annie or the engineer.

Some shops refuse to let Robes read their pages (Next, Arket and others answer 403; see
`link-import-health.md`). The build names each piece it couldn't read. For those, fill in `name`,
`brand`, the price, and add a photo file, then run the build again.

## Part 2: building and shipping (engineer, or Claude Code)

Run from `platform/`, on the folder Liberty shared:

```bash
pnpm --filter @robes/jobs seed:drop /path/to/folder
```

This reads every link and renders every picture into `/path/to/folder/out` to check. It writes
`app/src/server/seeds/<seed-id>.ts`. Read what it reports: links it couldn't read, captions that are
too long, pieces without a photo. Send those back to Liberty, then run it again. Check the generated
file: names, brands, prices, both links.

When it's clean, upload the pictures to **both** media buckets (`environments.md`), with that
environment's AWS role:

```bash
MEDIA_BUCKET=robes-staging-media AWS_REGION=eu-west-1 pnpm --filter @robes/jobs seed:drop /path/to/folder --upload
```

```bash
MEDIA_BUCKET=robes-prod-media AWS_REGION=eu-west-1 pnpm --filter @robes/jobs seed:drop /path/to/folder --upload
```

The pictures must be in a bucket before the code that names them deploys there.

Add the drop to `DROPS` in `app/src/server/seeds/index.ts` (import the new file beside
`XMAS_2026`). Run `pnpm lint`, `pnpm typecheck` and `pnpm test`, then open a PR into `beta`. The
drop needs no app release: the server lands it, so it reaches the iOS app and the web together.

The build reads shop pages from the machine it runs on, with the same guards as the isolated
fetcher (SEC-40: https only, no private addresses, 3 redirects, size and time caps). It holds AWS
credentials only with `--upload`, so run the reading pass without them first.

## Ending a drop

A drop ends on its `live_until`. To end it earlier, change `liveUntil` in its file (e.g.
`xmas-2026.ts`) to the day before, and ship. **Never delete a drop's file or take it out of
`DROPS`.** The file is what takes its unsaved looks out of each account. Looks a member saved stay
hers.

Two drops can overlap. Between drops, Suggested shows whatever else Robes has suggested.

## One look per avatar

Today a drop lands **all its looks in every account**. The `avatar` column records which Robes
model each look was styled for, but nothing yet shows a member only the look for her model.
Landing one look per account by model would be a change to `landSeeds` (pick the look whose
avatar matches her filed model in `app.avatars`) and needs a decision first.
