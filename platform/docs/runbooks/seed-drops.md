# Seeded drops: Liberty's suggested looks

A seeded drop is a set of looks Liberty styles that lands in every account's Lookbook, under
Suggested, signed "Suggested by Robes". Each look is one photograph and the pieces in it, each piece
with its shop link. A member saves the looks she likes. The pieces she doesn't own go to her
wishlist with their links. A drop runs between two dates. The day after the last date (in her own
calendar), the looks she has not saved leave her Lookbook. The looks she saved stay.

The Suggested tab has no header for a drop (Annie, 16 Dec 2026). The cards speak for themselves.

**The January drop (Annie, 16 Dec 2026): eight looks, one per archetype** (Classic, Minimalist,
Magpie, Romantic, Off Duty, Avant-Garde, Modern, Tomboy). Each is one of the three models from the
canvas "Robes onboarding archetypes: Liberty's looks", with its photograph and its pieces. Every
member gets all eight.

**Pieces come from the Shop's catalogue (Channel3), so Robes earns on them.** A link through
Channel3 records the visit and any purchase, and Robes may earn a commission (Terms, "Shop"). A
plain shop link earns nothing: the Christmas drop's links were plain. The catalogue also gives each
piece its picture (the product cut out), shown from Channel3's CDN as every Shop piece is.

**Each member sees Liberty's pick in her own shop and currency.** Liberty picks one product ("Zara
blue denim barrel leg jeans") with one link, from any country's site. The builder anchors it to
that product in the catalogue and asks for it in every market Robes serves (`SEED_MARKETS`: UK,
Ireland, France, Germany, Spain, Italy, the Netherlands, the rest of Europe, the US, Australia,
Canada): the same product's local link and price, else the same brand's same garment there. A
member gets her market's (`marketFor`: her currency, and her timezone for the euro); a euro member
with no offer of her own gets Ireland's. Where the brand doesn't sell it, she sees the drop's own
link with no price. Another brand's piece never stands in for Liberty's.

The code: the drop's file `app/src/server/seeds/<seed-id>.ts` (generated, never edited by hand), the
list of every drop in `app/src/server/seeds/index.ts` (`DROPS`), and the builder
`packages/jobs/scripts/build-seed-drop.ts`.

## Part 1: Liberty (no code)

1. **Copy the template.** Make a Google Sheet with three tabs from `seed-drop-template/`:
   `drop`, `looks` and `pieces`. Keep the header row of each as it is. The column order doesn't
   matter, and extra columns (for example `archetype`) are kept as notes and ignored by the build.
2. **`drop` tab (one row).**
   - `seed_id`: a short name for the drop, lowercase with hyphens, e.g. `jan-2027`. It is never
     shown to members. Each drop needs a new one.
   - `live_from`, `live_until`: the first and last day it shows, as `YYYY-MM-DD`.
3. **`looks` tab (one row per look).**
   - `order`: 1, 2, 3… the order of the grid.
   - `look_id`: the seed id's prefix and a number: `jan-01` … `jan-08`.
   - `archetype`: which archetype the look is (a note for the team; the build ignores it).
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
   - `product_url`: **paste the product link**, from any country's site. One link is enough: the
     build finds the same product in every market, and each member sees her own country's shop and
     price. Paste the plain product page, without tracking (`utm_…`, `gclid`). (Older sheets'
     `product_url_uk` / `product_url_ie` columns still work.)
   - That's all a piece needs. The build reads each link for the piece's name and brand, then finds
     that piece in the Shop's catalogue at the same shop, for its Channel3 link, picture and price.
   - **Or name it in words alone** (`name`, and `brand` if it matters, no link): the build takes the
     catalogue's nearest piece of that garment, the brand's first. Check what it picked.
   - `name`, `brand`, `price_gbp`, `price_eur`, `image`: otherwise **leave blank** unless the page
     gets something wrong or can't be read. Anything typed here wins.
5. **Photographs.** Put every look photograph (`jan-01.jpg` …) in one Drive folder with the
   sheet. Only add a piece's photo (and its file name in `image`) when the build reports that the
   shop's photo couldn't be read.
6. **Hand over.** Download each tab as CSV (File › Download › CSV) into the folder as `drop.csv`,
   `looks.csv` and `pieces.csv`, and share the folder with Annie or the engineer.

Some shops refuse to let Robes read their pages (Next, Arket and others answer 403; see
`link-import-health.md`). The build names each piece it couldn't read. For those, type the `name`
(and `brand`) beside the link: the catalogue is still searched at that shop. The build also names
each piece the catalogue doesn't carry: it keeps the shop's own link, which earns nothing. Swap it
for a piece the catalogue has where you can.

## Part 2: building and shipping (engineer, or Claude Code)

Run from `platform/`, on the folder Liberty shared, with the Shop's Channel3 key in the environment
(the value of the `channel3/api-key` secret in AWS Secrets Manager, as the workers read it). Without
it the build still runs, and every link goes straight to the shop and earns nothing.

```bash
CHANNEL3_API_KEY=<key> pnpm --filter @robes/jobs seed:drop /path/to/folder
```

This reads every link and renders every picture into `/path/to/folder/out` to check. It writes
`app/src/server/seeds/<seed-id>.ts`. Read what it reports: links it couldn't read, captions that are
too long, pieces without a photo, and for each piece the markets it isn't sold in. Send those back to Liberty, then run it again. Check the generated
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

## What the catalogue changes in the app

A piece found in the catalogue lands as a Shop piece does: its proposal carries the catalogue's
`picture` (no still of ours) and its Channel3 link. Her heart files the wish with both, so the
link from her Wishlist still goes through Channel3. Channel3's prices are the day the drop was
built: build a drop close to its first day.
