import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { parseEnv, type WorkerEnv, workerEnv } from '@robes/config';
import { notifyFlag } from '@robes/core/flags';
import {
  createDb,
  createRepositories,
  createSystemRepositories,
  type SystemRepositories,
  verifiedUserId,
} from '@robes/db';
import {
  createAnchorRenderer,
  createChannel3,
  createDayForecast,
  createDestinationWeather,
  createExpoPushSender,
  createHandlers,
  createInlineTransport,
  createJobAi,
  createJobBatch,
  createPlaceSearch,
  createShopFinder,
  createSqsTransport,
  createTripWeather,
  createWeather,
  type DetailRereadDeps,
  fetchLink,
  fetchPhoto,
  type JobLogger,
  type JobTransport,
  type NotifyDeps,
  type OvernightDeps,
  PHOTO_MAX_BYTES,
  type ReceiptDeps,
  type RequestPhoto,
  type RunOutcome,
  runJob,
  sendReceiptMail,
  sendUnreadReceiptMail,
} from '@robes/jobs';
import { createLogger } from '@robes/logger';
import { createMailer, type Mailer } from '@robes/mailer';
import { createMediaBucket, createMediaStorage, type MediaStorage } from '@robes/media/storage';
import { attachFetchedPhoto } from './photos';
import { tracedLedger, traceShare } from './tracing';

// Long enough for the fetch queue's retries (SEC-40 fetcher: batch 1, 30 s timeout).
const PHOTO_UPLOAD_TTL_SECONDS = 15 * 60;

export interface WorkerContext {
  system: SystemRepositories;
  // The media bucket, when this function has one (MEDIA_BUCKET is set only where S3 is granted).
  storage: MediaStorage | null;
  logger: JobLogger;
  run(jobId: string): Promise<RunOutcome>;
  // Where re-enqueued jobs go: SQS when configured, in-process in dev.
  transport(): JobTransport;
  // Everything notifyFn needs to send the email sequence; throws where mail isn't configured.
  notify(): Promise<NotifyDeps>;
  // The overnight Today look (batchFn): selection, Batch API, and the interactive fallback.
  overnight(): Promise<OvernightDeps>;
  // The one-off re-read of existing wardrobes for a defining detail (the `detail:reread` CLI).
  detailReread(): DetailRereadDeps;
  // Everything inboundFn needs to turn a forwarded receipt into a held Inbox row.
  inbound(): Promise<ReceiptDeps>;
  // Asks the isolated fetcher for a product photo; unset where the fetch queue or bucket isn't.
  requestPhoto?: RequestPhoto;
  // Waits for in-process runs started by the dev transport, then closes the pool.
  close(): Promise<void>;
}

async function readSecret(arn: string | undefined): Promise<string> {
  const res = await new SecretsManagerClient({}).send(new GetSecretValueCommand({ SecretId: arn }));
  if (!res.SecretString) throw new Error('secret has no value');
  return res.SecretString;
}

async function resolveDatabaseUrl(env: WorkerEnv): Promise<string> {
  return env.DATABASE_URL ?? readSecret(env.DATABASE_URL_SECRET_ARN);
}

async function resolveGeminiKey(env: WorkerEnv): Promise<string | undefined> {
  if (env.GEMINI_API_KEY) return env.GEMINI_API_KEY;
  return env.GEMINI_API_KEY_SECRET_ARN ? readSecret(env.GEMINI_API_KEY_SECRET_ARN) : undefined;
}

async function resolveChannel3Key(env: WorkerEnv): Promise<string | undefined> {
  if (env.CHANNEL3_API_KEY) return env.CHANNEL3_API_KEY;
  return env.CHANNEL3_API_KEY_SECRET_ARN ? readSecret(env.CHANNEL3_API_KEY_SECRET_ARN) : undefined;
}

async function resolveUnsubKey(env: WorkerEnv): Promise<string | undefined> {
  if (env.UNSUB_HMAC_KEY) return env.UNSUB_HMAC_KEY;
  return env.UNSUB_HMAC_KEY_SECRET_ARN ? readSecret(env.UNSUB_HMAC_KEY_SECRET_ARN) : undefined;
}

async function resolveExpoToken(env: WorkerEnv): Promise<string | undefined> {
  if (env.EXPO_ACCESS_TOKEN) return env.EXPO_ACCESS_TOKEN;
  return env.EXPO_ACCESS_TOKEN_SECRET_ARN
    ? readSecret(env.EXPO_ACCESS_TOKEN_SECRET_ARN)
    : undefined;
}

// SMTP to the local mail catcher in dev; SES (the function role) in AWS (ADR-021).
function workerMailer(env: WorkerEnv): Mailer {
  return env.SMTP_URL
    ? createMailer({ transport: 'smtp', url: env.SMTP_URL, from: env.MAIL_FROM })
    : createMailer({
        transport: 'ses',
        region: env.AWS_REGION ?? 'eu-west-1',
        from: env.MAIL_FROM,
        configurationSet: env.SES_CONFIGURATION_SET,
      });
}

async function createWorkerContext(): Promise<WorkerContext> {
  const env = parseEnv(workerEnv, process.env);
  const db = createDb({
    connectionString: await resolveDatabaseUrl(env),
    max: 2,
    applicationName: 'robes-worker',
  });
  const system = createSystemRepositories(db);
  const { consents, admin } = createRepositories(db);
  const ledger = tracedLedger(system.ledger, async (id) => {
    const userId = verifiedUserId(id);
    const answers = await consents.current(userId);
    // Only a call that could send something asks whether the account is the team's own.
    return traceShare(answers, answers.analytics === true && (await admin.isAdmin(userId)));
  });
  const logger = createLogger({ service: 'robes-workers' });
  const storage = env.MEDIA_BUCKET
    ? createMediaStorage(
        createMediaBucket({
          bucket: env.MEDIA_BUCKET,
          region: env.AWS_REGION ?? 'eu-west-1',
          endpoint: env.MEDIA_S3_ENDPOINT,
          credentials:
            env.MEDIA_S3_ACCESS_KEY_ID && env.MEDIA_S3_SECRET_ACCESS_KEY
              ? {
                  accessKeyId: env.MEDIA_S3_ACCESS_KEY_ID,
                  secretAccessKey: env.MEDIA_S3_SECRET_ACCESS_KEY,
                }
              : undefined,
        }),
      )
    : null;
  // Dev only: no S3 event locally, so frames the worker draws are rendered in-process when a CLI
  // registered a renderer; in AWS RenditionFn does this from the ObjectCreated event.
  const onGenerated =
    env.APP_ENV === 'dev' && storage && localRenderer
      ? localRenderer({ storage, assets: system.assets })
      : undefined;
  // Only the functions infra grants the Gemini secret build AI (rendition, maintenance and notify
  // hold none); outside dev a missing key leaves them without AI handlers rather than crashing.
  const geminiApiKey = await resolveGeminiKey(env);
  const ai =
    storage && (geminiApiKey || env.APP_ENV === 'dev')
      ? createJobAi({ appEnv: env.APP_ENV, geminiApiKey })
      : null;
  // Real pieces for the ones a styling job proposes (Shop on): only where the catalogue's key is
  // granted, and only while the `shop` flag is on, read as each job asks.
  const channel3Key = await resolveChannel3Key(env);
  const shop = channel3Key
    ? createShopFinder(
        createChannel3(channel3Key),
        () => createRepositories(db).flags.isEnabled('shop'),
        logger,
      )
    : undefined;
  // A product photo (a receipt line's or a pasted link's) goes to the isolated fetcher (SEC-40)
  // with a form presigned for its one key, so the fetcher uploads it holding no rights of its
  // own; in dev the same guarded fetch uploads it here, and it is rendered and read in-process.
  // `run` is called only once a photo is in, by when it is defined.
  const fetchQueue = env.FETCH_QUEUE_URL;
  const photoForm = (s: MediaStorage, key: string) =>
    s.presignPost(key, { maxBytes: PHOTO_MAX_BYTES, expiresIn: PHOTO_UPLOAD_TTL_SECONDS });
  const requestPhoto: RequestPhoto | undefined = !storage
    ? undefined
    : fetchQueue
      ? async ({ jobId, url, key }) => {
          const upload = await photoForm(storage, key);
          await new SQSClient({}).send(
            new SendMessageCommand({
              QueueUrl: fetchQueue,
              MessageBody: JSON.stringify({ jobId, url, kind: 'photo', upload }),
            }),
          );
        }
      : env.APP_ENV === 'dev'
        ? async ({ jobId, url, key }) => {
            const upload = await photoForm(storage, key);
            const result = await fetchPhoto(url, upload, { localUpload: true });
            const deps = { jobs: system.jobs, ...(onGenerated ? { onStored: onGenerated } : {}) };
            if (await attachFetchedPhoto(deps, jobId, result)) await run(jobId);
          }
        : undefined;
  // Generated frames land as uploads, so the S3 event renders them; no onGenerated here.
  // Link imports need no AI or bucket; in AWS the isolated fetcher attaches the page result,
  // in dev the same SSRF-guarded fetch runs in-process.
  const linkImport = {
    intake: system.inboxIntake,
    logger,
    ...(requestPhoto ? { requestPhoto } : {}),
    ...(env.APP_ENV === 'dev' ? { fetchLink: (url: string) => fetchLink(url) } : {}),
  };
  const handlers = createHandlers(
    storage && ai
      ? {
          linkImport,
          wardrobeAnalyse: {
            ai,
            storage,
            pieces: system.pieces,
            ledger,
            ...(onGenerated ? { onGenerated } : {}),
          },
          // Crops land as uploads, so the S3 event renders them.
          wardrobePieces: {
            ai,
            storage,
            reads: system.photoReads,
            ledger,
            ...(onGenerated ? { onGenerated } : {}),
          },
          stylePiece: {
            ai,
            storage,
            styling: system.styling,
            suggested: system.suggested,
            cells: system.modelRender,
            forecast: createDayForecast(),
            destination: createDestinationWeather(),
            places: createPlaceSearch(),
            ledger,
            ...(shop ? { shop } : {}),
          },
          lookRender: {
            ai,
            storage,
            styling: system.styling,
            frames: system.frames,
            model: system.modelRender,
            suggested: system.suggested,
            stylist: system.stylistFrames,
            ledger,
            ...(onGenerated ? { onGenerated } : {}),
          },
          lookAsk: {
            ai,
            styling: system.styling,
            suggested: system.suggested,
            lookPrompt: system.lookPrompt,
            pieces: system.pieces,
            ledger,
            ...(shop ? { shop } : {}),
          },
          receiptRead: {
            ai,
            storage,
            intake: system.inboxIntake,
            assets: system.assets,
            ledger,
          },
          avatarCell: {
            ai,
            storage,
            cells: system.avatarCells,
            ledger,
            twin: {
              storage,
              model: system.modelRender,
              styling: system.styling,
              ...(onGenerated ? { onGenerated } : {}),
            },
          },
          styleAnalyse: { ai, storage, profiles: system.styleAnalysis, ledger },
          styleBrief: {
            ai,
            brief: system.styleBrief,
            styling: system.styling,
            ledger,
          },
          // Frames land as uploads, so the S3 event renders them (no onGenerated).
          daily: {
            ai,
            storage,
            styling: system.styling,
            ledger,
            weather: createWeather(),
            destination: createDestinationWeather(),
          },
          travel: {
            ai,
            styling: system.styling,
            ledger,
            tripWeather: createTripWeather(),
          },
        }
      : { linkImport },
  );
  const run = (jobId: string): Promise<RunOutcome> =>
    runJob(jobId, { jobs: system.jobs, handlers, logger });
  const inline: Promise<void>[] = [];
  const queueUrl = env.JOBS_INTERACTIVE_QUEUE_URL;
  const transport = queueUrl
    ? createSqsTransport({ queueUrl })
    : env.APP_ENV === 'dev'
      ? createInlineTransport({ run, schedule: (task) => void inline.push(task()), logger })
      : null;

  return {
    system,
    storage,
    logger,
    run,
    ...(requestPhoto ? { requestPhoto } : {}),
    transport() {
      if (!transport) throw new Error('JOBS_INTERACTIVE_QUEUE_URL is required outside dev');
      return transport;
    },
    async notify() {
      const unsubSecret = await resolveUnsubKey(env);
      if (!env.APP_URL || !unsubSecret) {
        throw new Error('notify needs APP_URL and the unsubscribe key');
      }
      return {
        notifier: system.notifier,
        mailer: workerMailer(env),
        appUrl: env.APP_URL,
        unsubSecret,
        replyTo: env.NOTIFY_REPLY_TO,
        logger,
        tripsOn: () => createRepositories(db).flags.isEnabled('trips'),
        kindsOn: async (kinds) => {
          const on = await createRepositories(db).flags.enabledAmong(kinds.map(notifyFlag));
          return new Set(kinds.filter((k) => on.has(notifyFlag(k))));
        },
        push: {
          sender: createExpoPushSender({ accessToken: await resolveExpoToken(env) }),
          tokens: system.pushDelivery,
        },
      };
    },
    async overnight() {
      if (!storage || !ai || !transport) {
        throw new Error('overnight needs the media bucket, AI and the interactive queue');
      }
      return {
        overnight: system.overnight,
        jobs: system.jobs,
        capacity: { isExhausted: system.ledger.isExhausted },
        daily: {
          ai,
          storage,
          styling: system.styling,
          ledger,
          weather: createWeather(),
        },
        batch: createJobBatch({ appEnv: env.APP_ENV, geminiApiKey }),
        transport,
        renderAnchor: createAnchorRenderer({ repos: createRepositories(db), transport, logger }),
        logger,
      };
    },
    detailReread() {
      if (!storage || !ai) throw new Error('the detail re-read needs the media bucket and AI');
      return { ai, storage, pieces: system.detailReread, ledger, logger };
    },
    async inbound() {
      if (!storage || !ai) throw new Error('inbound needs MEDIA_BUCKET');
      const domain =
        env.INBOUND_MAIL_DOMAIN ?? (env.APP_ENV === 'dev' ? 'in.robes.local' : undefined);
      if (!domain) throw new Error('inbound needs INBOUND_MAIL_DOMAIN');
      const unsubSecret = await resolveUnsubKey(env);
      const mail =
        env.APP_URL && unsubSecret
          ? {
              notifier: system.notifier,
              mailer: workerMailer(env),
              appUrl: env.APP_URL,
              unsubSecret,
              on: () => createRepositories(db).flags.isEnabled(notifyFlag('receipt')),
            }
          : null;
      return {
        ai,
        storage,
        intake: system.inboxIntake,
        ledger,
        domain,
        logger,
        ...(requestPhoto ? { requestPhoto } : {}),
        ...(mail
          ? {
              onHeld: async (held) => void (await sendReceiptMail(mail, held)),
              onUnread: async (unread) => void (await sendUnreadReceiptMail(mail, unread)),
            }
          : {}),
      };
    },
    async close() {
      await Promise.all(inline);
      await db.destroy();
    },
  };
}

type LocalRenderer = (deps: {
  storage: MediaStorage;
  assets: SystemRepositories['assets'];
}) => (key: string) => Promise<void>;
let localRenderer: LocalRenderer | undefined;

// Local CLIs only (never a Lambda entry): sharp must stay out of every worker bundle but
// RenditionFn's, so the renderer is injected by the caller rather than imported here.
export function setLocalRenditions(renderer: LocalRenderer): void {
  localRenderer = renderer;
}

let current: Promise<WorkerContext> | undefined;

// One context per Lambda container; a failed cold start is retried on the next invocation.
export function workerContext(): Promise<WorkerContext> {
  current ??= createWorkerContext().catch((err: unknown) => {
    current = undefined;
    throw err;
  });
  return current;
}
