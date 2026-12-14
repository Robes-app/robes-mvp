# Render trials

Before a new avatar prompt version (`packages/ai/src/prompts/avatar/vN.ts`) ships, draw the trial
set against Gemini. The unit tests check a prompt's words. Only a real draw shows whether Gemini will
draw it: avatar v15 passed every test on 3 Dec and was refused eight times by testers on 9 Dec
(a coat with nothing under it).

## Run it

From `platform/`, with a Gemini API key in env (the staging key is fine; never paste it into a file
in the repo):

```bash
GEMINI_API_KEY=… pnpm --filter @robes/ai trial:render
```

It draws each look in `packages/ai/src/trials/render.ts` twice on Robes model 1, with the prompt
this checkout serves, and prints the folder holding the pictures and `report.md`. Twelve trials at
two draws each is 24 pictures, about $1.70.

Options: `--runs=3` (refusals come and go), `--only=coat-no-top,plunge-gown`, `--model=1…5`,
`--out=<folder>`.

## Read it

- **Exit 1, a trial "refused":** Gemini returned no picture. The report gives its reason
  (`IMAGE_SAFETY`, `PROHIBITED_CONTENT`…). Don't ship the prompt; the trial's "why" names the rule
  it guards.
- **All drawn:** open each picture beside its trial's "why" (a coat done up, no panel in a V, no
  invented shirt). A drawn picture can still be wrong.

## Keep the set current

When a tester's drawing fails or comes out wrong in a new way, add the look as a trial with the
date and who found it in `why`, and a prompt test in `render.test.ts` if it guards a rule. Pieces ride
by name only (no photo of hers is kept in the repo), so a failure that needs her photo to happen
won't show here.

## Redraw trials (avatar v20)

`pnpm --filter @robes/ai trial:redraw` checks that a redraw keeps the rest of the look: each trial
in `src/trials/redraw.ts` is changed a piece at a time, drawn A (anew) and B (anchored). `--root`
anchors every step on the first fresh picture with every change since (what production does);
`--no-a` skips the fresh draws; `--reuse=<dir>` takes each run's before picture from an earlier
trial; `--dir=<folder>` runs one change on her real photos (kept outside the repo). Keep runs
small (`--runs=1`, `--only=…`): about $0.07 a picture.
