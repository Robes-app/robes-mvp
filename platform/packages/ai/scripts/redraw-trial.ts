import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { anchoredRender, buildRenderPrompt } from '@robes/ai/prompts/avatar';
import { AiError, createGeminiProvider } from '../src';
import { REDRAW_TRIALS, type RedrawTrial } from '../src/trials/redraw';

// pnpm --filter @robes/ai trial:redraw — does a redraw keep the rest of the look? (Abby, 12 Dec: her
// own bag swapped in, the dress came back mid-calf and the necklace a beaded strand.) Each change is
// drawn two ways: A, the whole look again as production does today; B, the same prompt with the
// picture before the change as the last image and what changed (avatar v20's `anchoredRender`).
//
// Scenario mode (default): the trials in src/trials/redraw.ts, pieces by name on a Robes model.
// Each run draws the look's before, then walks its steps: A from scratch at every step, B anchored
// on B's own last picture, so drift has the whole chain to build up over.
//   --runs=2      chains per trial      --only=a,b   just these trials
//   --model=1     Robes model 1–5       --out=<dir>  where pictures and report.md go
//
// Photo mode (--dir=<folder>, never in the repo: her photographs): one change on her real pieces.
// The folder holds model, piece-1 … piece-n (jpg, png or webp, in the prompt's IMAGE order),
// before-prompt.txt, after-prompt.txt (as production sent them), changed.txt, optional before.jpg,
// and before-pieces.txt (how many piece images the before uses; default all but one).
//
// Needs GEMINI_API_KEY in env. Costs about $0.07 a picture.

const arg = (name: string): string | undefined =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error('trial:redraw needs GEMINI_API_KEY in env (docs/runbooks/render-trials.md).');
  process.exit(1);
}

type Ref = { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; data: Uint8Array };
const MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
} as const;

const runs = Math.max(1, Math.min(5, Number(arg('runs') ?? 2) || 2));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const out = arg('out') ?? join(tmpdir(), 'robes-redraw-trials', stamp);
mkdirSync(out, { recursive: true });

const ai = createGeminiProvider({ apiKey: key });
let costMicros = 0;
interface Row {
  trial: string;
  name: string;
  result: 'drawn' | 'refused' | 'error';
  detail: string;
  file?: string;
}
const rows: Row[] = [];

async function draw(trial: string, name: string, prompt: string, references: Ref[]) {
  writeFileSync(join(out, `${name}.prompt.txt`), prompt);
  process.stdout.write(`${name} … `);
  try {
    const { image, usage } = await ai.generateImage({
      feature: 'avatar.render.trial',
      capability: 'image.hero',
      prompt,
      references,
      aspectRatio: '4:5',
      signal: AbortSignal.timeout(90_000),
    });
    costMicros += usage.costMicros;
    const file = `${name}.${image.mimeType.split('/')[1]}`;
    writeFileSync(join(out, file), image.data);
    rows.push({ trial, name, result: 'drawn', detail: '', file });
    console.log('drawn');
    return { mimeType: image.mimeType as Ref['mimeType'], data: image.data };
  } catch (err) {
    if (err instanceof AiError && err.usage) costMicros += err.usage.costMicros;
    const blocked = err instanceof AiError && err.code === 'blocked';
    const detail =
      err instanceof AiError ? (err.usage?.refusal ?? err.code) : String(err).slice(0, 120);
    rows.push({ trial, name, result: blocked ? 'refused' : 'error', detail });
    console.log(blocked ? `REFUSED (${detail})` : `error (${detail})`);
    return null;
  }
}

const dir = arg('dir');
if (dir) await photoMode(dir);
else await scenarioMode();

async function scenarioMode() {
  const only = arg('only')?.split(',').filter(Boolean);
  const modelN = Number(arg('model') ?? 1);
  if (!(modelN >= 1 && modelN <= 5)) throw new Error('--model is 1 to 5');
  const here = dirname(fileURLToPath(import.meta.url));
  const portrait: Ref = {
    mimeType: 'image/jpeg',
    data: readFileSync(
      resolve(here, `../../../scripts/migrate/seed/robes-models/w-r${modelN}@v2.jpg`),
    ),
  };
  const trials = only ? REDRAW_TRIALS.filter((t) => only.includes(t.id)) : REDRAW_TRIALS;
  if (trials.length === 0) throw new Error(`no trial matches --only`);
  const promptOf = (t: RedrawTrial, pieces: RedrawTrial['before']) =>
    buildRenderPrompt(t.gender, pieces, { face: false, figure: t.figure });

  // --root: every step anchors on the look's fresh picture with every change since it, so no
  // picture is more than one edit from a fresh draw. --no-a skips the full redraws.
  // --reuse=<dir> takes each run's before from an earlier trial instead of drawing it.
  const root = process.argv.includes('--root');
  const skipA = process.argv.includes('--no-a');
  const reuse = arg('reuse');
  for (const t of trials) {
    for (let run = 1; run <= runs; run++) {
      const name = `${t.id}-r${run}-0-before`;
      const kept = reuse && existsSync(join(reuse, `${name}.jpeg`));
      const before: Ref | null = kept
        ? { mimeType: 'image/jpeg', data: readFileSync(join(reuse, `${name}.jpeg`)) }
        : await draw(t.id, name, promptOf(t, t.before), [portrait]);
      if (!before) continue;
      if (kept) writeFileSync(join(out, `${name}.jpeg`), before.data);
      let last: Ref | null = before;
      const since: string[] = [];
      for (const [i, step] of t.steps.entries()) {
        const prompt = promptOf(t, step.pieces);
        since.push(step.changed);
        if (!skipA) await draw(t.id, `${t.id}-r${run}-${i + 1}-A`, prompt, [portrait]);
        // B needs a picture to anchor on: a refusal ends its chain there.
        if (!last) continue;
        const drawn = await draw(
          t.id,
          `${t.id}-r${run}-${i + 1}-B`,
          anchoredRender(prompt, 2, root ? since : [step.changed]),
          [portrait, root ? before : last],
        );
        last = root ? before : drawn;
      }
    }
  }
}

async function photoMode(folder: string) {
  const image = (stem: string): Ref | null => {
    for (const ext of Object.keys(MIME) as (keyof typeof MIME)[]) {
      const path = join(folder, `${stem}${ext}`);
      if (existsSync(path)) return { mimeType: MIME[ext], data: readFileSync(path) };
    }
    return null;
  };
  const text = (name: string) => readFileSync(join(folder, name), 'utf8').trim();
  const model = image('model');
  if (!model) throw new Error('no model image in --dir');
  const pieces: Ref[] = [];
  for (let i = 1; ; i++) {
    const p = image(`piece-${i}`);
    if (!p) break;
    pieces.push(p);
  }
  const beforePieces = existsSync(join(folder, 'before-pieces.txt'))
    ? Number(text('before-pieces.txt'))
    : pieces.length - 1;
  const after = text('after-prompt.txt');
  const b = anchoredRender(after, pieces.length + 2, [text('changed.txt')]);
  const before =
    image('before') ??
    (await draw('photo', 'before', text('before-prompt.txt'), [
      model,
      ...pieces.slice(0, beforePieces),
    ]));
  if (!before) return;
  for (let run = 1; run <= runs; run++) {
    await draw('photo', `A-${run}`, after, [model, ...pieces]);
    await draw('photo', `B-${run}`, b, [model, ...pieces, before]);
  }
}

const failed = rows.filter((r) => r.result !== 'drawn');
const report = [
  `# Redraw trials — ${stamp}`,
  '',
  `${runs} run(s); about $${(costMicros / 1_000_000).toFixed(2)}. A redraws the whole look; B is anchored on the picture before the change. Steps are numbered in order; 0 is the look's first picture.`,
  '',
  failed.length
    ? `**${failed.length} of ${rows.length} draws did not come back.**`
    : `All ${rows.length} draws came back. Compare each B with the picture before it, and with A.`,
  '',
  '| Trial | Draw | Result |',
  '|---|---|---|',
  ...rows.map(
    (r) =>
      `| ${r.trial} | ${r.name} | ${r.file ? `[drawn](${r.file})` : `**${r.result}** ${r.detail}`} |`,
  ),
  '',
  'Each draw’s full prompt is beside it as `<draw>.prompt.txt`.',
  '',
].join('\n');
writeFileSync(join(out, 'report.md'), report);
console.log(
  `\n${rows.length - failed.length} of ${rows.length} drawn, about $${(costMicros / 1_000_000).toFixed(2)}. Report: ${join(out, 'report.md')}`,
);
process.exit(failed.length ? 1 : 0);
