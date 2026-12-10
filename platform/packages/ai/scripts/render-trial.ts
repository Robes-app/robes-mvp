import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AiError, createGeminiProvider } from '../src';
import { RENDER_TRIALS, trialPrompt } from '../src/trials/render';

// pnpm --filter @robes/ai trial:render — draws every render trial against Gemini with the avatar
// prompt version this checkout serves, and says which ones Gemini would not draw
// (docs/runbooks/render-trials.md). Run it before a new avatar prompt version ships.
//   --runs=2        draws per trial (refusals come and go; v15's coat drew one time in three)
//   --only=a,b      just these trials
//   --model=1       which Robes model portrait stands in for her model (1–5)
//   --out=<dir>     where the pictures and report.md go (default: a fresh folder in the temp dir)
// Needs GEMINI_API_KEY in env. Costs about $0.07 a picture. Exits 1 if any draw came back empty.

const arg = (name: string): string | undefined =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error('trial:render needs GEMINI_API_KEY in env (docs/runbooks/render-trials.md).');
  process.exit(1);
}

const runs = Math.max(1, Math.min(5, Number(arg('runs') ?? 2) || 2));
const only = arg('only')?.split(',').filter(Boolean);
const modelN = Number(arg('model') ?? 1);
if (!(modelN >= 1 && modelN <= 5)) {
  console.error('--model is 1 to 5');
  process.exit(1);
}
const trials = only ? RENDER_TRIALS.filter((t) => only.includes(t.id)) : RENDER_TRIALS;
if (trials.length === 0) {
  console.error(`no trial matches --only; trials: ${RENDER_TRIALS.map((t) => t.id).join(', ')}`);
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const portrait = readFileSync(
  resolve(here, `../../../scripts/migrate/seed/robes-models/w-r${modelN}@v2.jpg`),
);
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const out = arg('out') ?? join(tmpdir(), 'robes-render-trials', stamp);
mkdirSync(out, { recursive: true });

const ai = createGeminiProvider({ apiKey: key });
interface Row {
  id: string;
  run: number;
  result: 'drawn' | 'refused' | 'error';
  detail: string;
  file?: string;
}
const rows: Row[] = [];
let costMicros = 0;

for (const t of trials) {
  const prompt = trialPrompt(t);
  writeFileSync(join(out, `${t.id}.prompt.txt`), prompt);
  for (let run = 1; run <= runs; run++) {
    process.stdout.write(`${t.id} #${run} … `);
    try {
      const { image, usage } = await ai.generateImage({
        feature: 'avatar.render.trial',
        capability: 'image.hero',
        prompt,
        references: [{ mimeType: 'image/jpeg', data: portrait }],
        aspectRatio: '4:5',
        signal: AbortSignal.timeout(90_000),
      });
      costMicros += usage.costMicros;
      const file = `${t.id}-${run}.${image.mimeType.split('/')[1]}`;
      writeFileSync(join(out, file), image.data);
      rows.push({ id: t.id, run, result: 'drawn', detail: '', file });
      console.log('drawn');
    } catch (err) {
      if (err instanceof AiError && err.usage) costMicros += err.usage.costMicros;
      const blocked = err instanceof AiError && err.code === 'blocked';
      const detail =
        err instanceof AiError ? (err.usage?.refusal ?? err.code) : String(err).slice(0, 120);
      rows.push({ id: t.id, run, result: blocked ? 'refused' : 'error', detail });
      console.log(blocked ? `REFUSED (${detail})` : `error (${detail})`);
    }
  }
}

const failed = rows.filter((r) => r.result !== 'drawn');
const report = [
  `# Render trials — ${stamp}`,
  '',
  `Avatar prompt as this checkout serves it; Robes model ${modelN}; ${runs} draw(s) a trial; about $${(costMicros / 1_000_000).toFixed(2)}.`,
  '',
  failed.length
    ? `**${failed.length} of ${rows.length} draws did not come back (refused or failed).** Look at those trials before shipping.`
    : `All ${rows.length} draws came back. Now look at each picture against its trial's "why".`,
  '',
  '| Trial | Draw | Result | Why it is in the set |',
  '|---|---|---|---|',
  ...rows.map((r) => {
    const why = trials.find((t) => t.id === r.id)?.why ?? '';
    const result = r.file ? `[drawn](${r.file})` : `**${r.result}** ${r.detail}`;
    return `| ${r.id} | ${r.run} | ${result} | ${why} |`;
  }),
  '',
  'Each trial’s full prompt is beside its pictures as `<trial>.prompt.txt`.',
  '',
].join('\n');
writeFileSync(join(out, 'report.md'), report);

console.log(
  `\n${rows.length - failed.length} of ${rows.length} drawn. Report: ${join(out, 'report.md')}`,
);
process.exit(failed.length ? 1 : 0);
