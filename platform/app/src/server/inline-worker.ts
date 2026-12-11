import 'server-only';
import { createSystemRepositories } from '@robes/db';
import {
  createChannel3,
  createDayForecast,
  createDestinationWeather,
  createHandlers,
  createJobAi,
  createPlaceSearch,
  createShopFinder,
  createTripWeather,
  createWeather,
  fetchLink,
  type RunOutcome,
  runJob,
} from '@robes/jobs';
import { db } from './db';
import { env } from './env';
import { isFlagEnabled } from './flags';
import { logger } from './logger';
import { mediaStorage } from './media';

// Dev-only worker pipeline inside the web process (see jobs.ts); never reachable from a route.
const system = createSystemRepositories(db);
const ai = createJobAi({ appEnv: env.APP_ENV, geminiApiKey: env.GEMINI_API_KEY });
// Real pieces for the ones a styling job proposes (Shop on), as the workers find them in AWS.
const shop = env.CHANNEL3_API_KEY
  ? createShopFinder(createChannel3(env.CHANNEL3_API_KEY), () => isFlagEnabled('shop'), logger)
  : undefined;
const renderLocally = async (key: string) => (await import('./local-rendition')).renderLocally(key);
const handlers = createHandlers({
  // Same SSRF guard as the isolated fetcher; ALLOW_PRIVATE_FETCH (dev only) lets e2e use a local page.
  linkImport: {
    intake: system.inboxIntake,
    fetchLink: (url) => fetchLink(url, { allowPrivate: env.ALLOW_PRIVATE_FETCH !== undefined }),
  },
  wardrobeAnalyse: {
    ai,
    storage: mediaStorage,
    pieces: system.pieces,
    ledger: system.ledger,
    onGenerated: renderLocally,
  },
  wardrobePieces: {
    ai,
    storage: mediaStorage,
    reads: system.photoReads,
    ledger: system.ledger,
    onGenerated: renderLocally,
  },
  styleAnalyse: {
    ai,
    storage: mediaStorage,
    profiles: system.styleAnalysis,
    ledger: system.ledger,
  },
  styleBrief: { ai, brief: system.styleBrief, styling: system.styling, ledger: system.ledger },
  stylePiece: {
    ai,
    storage: mediaStorage,
    styling: system.styling,
    suggested: system.suggested,
    cells: system.modelRender,
    forecast: createDayForecast(),
    destination: createDestinationWeather(),
    places: createPlaceSearch(),
    ledger: system.ledger,
    ...(shop ? { shop } : {}),
    // Stand-in for the S3 event → RenditionFn, as for uploads.
    onGenerated: renderLocally,
  },
  lookRender: {
    ai,
    storage: mediaStorage,
    styling: system.styling,
    frames: system.frames,
    model: system.modelRender,
    suggested: system.suggested,
    stylist: system.stylistFrames,
    ledger: system.ledger,
    onGenerated: renderLocally,
  },
  lookAsk: {
    ai,
    styling: system.styling,
    suggested: system.suggested,
    lookPrompt: system.lookPrompt,
    pieces: system.pieces,
    ledger: system.ledger,
    ...(shop ? { shop } : {}),
  },
  avatarCell: {
    ai,
    storage: mediaStorage,
    cells: system.avatarCells,
    ledger: system.ledger,
    twin: {
      storage: mediaStorage,
      model: system.modelRender,
      styling: system.styling,
      onGenerated: renderLocally,
    },
  },
  daily: {
    ai,
    storage: mediaStorage,
    styling: system.styling,
    ledger: system.ledger,
    weather: createWeather(),
    destination: createDestinationWeather(),
    onGenerated: renderLocally,
  },
  travel: { ai, styling: system.styling, ledger: system.ledger, tripWeather: createTripWeather() },
});

export function runInline(jobId: string): Promise<RunOutcome> {
  return runJob(jobId, { jobs: system.jobs, handlers, logger });
}
