import { z } from 'zod';

const DEV_ONLY_FLAGS = [
  'ALLOW_PRIVATE_FETCH',
  'NOTIFY_DEBUG',
  'JOBS_TRANSPORT_INLINE',
  'SEEDS_OFF',
] as const;

const optionalSecret = z.string().min(1).optional();

type Issues = z.RefinementCtx;

const mediaEnv = z.object({
  MEDIA_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
  MEDIA_S3_REGION: z.string().min(1).default('eu-west-1'),
  // MinIO locally; unset in AWS (the SDK picks the regional endpoint).
  MEDIA_S3_ENDPOINT: z.url().optional(),
  // Local MinIO only: deployed envs use the Vercel OIDC role, never long-lived keys (SEC-73).
  MEDIA_S3_ACCESS_KEY_ID: optionalSecret,
  MEDIA_S3_SECRET_ACCESS_KEY: optionalSecret,
  // Origin images are served from (CloudFront, e.g. https://media.byrobes.com); CSP img-src.
  MEDIA_PUBLIC_ORIGIN: z.url().optional(),
  MEDIA_CLOUDFRONT_KEY_PAIR_ID: optionalSecret,
  // PEM; `\n` escapes are accepted for single-line env stores.
  MEDIA_CLOUDFRONT_PRIVATE_KEY: optionalSecret,
  // Parent domain shared by app and media host (e.g. byrobes.com) so web signed cookies reach it.
  MEDIA_COOKIE_DOMAIN: z.string().min(3).optional(),
});

type MediaFields = z.infer<typeof mediaEnv>;

function checkMedia(env: MediaFields & { APP_ENV: string }, ctx: Issues): void {
  const issue = (path: keyof MediaFields, message: string): void =>
    ctx.addIssue({ code: 'custom', path: [path], message });
  const signing = [env.MEDIA_CLOUDFRONT_KEY_PAIR_ID, env.MEDIA_CLOUDFRONT_PRIVATE_KEY];
  if (signing.some(Boolean) && !signing.every(Boolean)) {
    issue('MEDIA_CLOUDFRONT_PRIVATE_KEY', 'CloudFront signing needs key pair id and private key');
  }
  if (signing.some(Boolean) && !env.MEDIA_PUBLIC_ORIGIN) {
    issue('MEDIA_PUBLIC_ORIGIN', 'required with CloudFront signing');
  }
  if (Boolean(env.MEDIA_S3_ACCESS_KEY_ID) !== Boolean(env.MEDIA_S3_SECRET_ACCESS_KEY)) {
    issue('MEDIA_S3_SECRET_ACCESS_KEY', 'S3 credentials need id and secret');
  }
  if (env.APP_ENV === 'dev') {
    if (!env.MEDIA_S3_ENDPOINT) issue('MEDIA_S3_ENDPOINT', 'set the MinIO endpoint in dev');
    return;
  }
  if (!signing.every(Boolean)) {
    issue('MEDIA_CLOUDFRONT_KEY_PAIR_ID', 'CloudFront signing is required outside dev');
  }
  if (env.MEDIA_PUBLIC_ORIGIN && !env.MEDIA_PUBLIC_ORIGIN.startsWith('https://')) {
    issue('MEDIA_PUBLIC_ORIGIN', 'must be https outside dev');
  }
  if (env.MEDIA_S3_ACCESS_KEY_ID) issue('MEDIA_S3_ACCESS_KEY_ID', 'not allowed outside dev');
}

function mediaConfig(env: MediaFields) {
  const endpointOrigin = env.MEDIA_S3_ENDPOINT && new URL(env.MEDIA_S3_ENDPOINT).origin;
  const cloudfront =
    env.MEDIA_PUBLIC_ORIGIN && env.MEDIA_CLOUDFRONT_KEY_PAIR_ID && env.MEDIA_CLOUDFRONT_PRIVATE_KEY
      ? {
          origin: new URL(env.MEDIA_PUBLIC_ORIGIN).origin,
          keyPairId: env.MEDIA_CLOUDFRONT_KEY_PAIR_ID,
          privateKey: env.MEDIA_CLOUDFRONT_PRIVATE_KEY.replace(/\\n/g, '\n'),
          cookieDomain: env.MEDIA_COOKIE_DOMAIN,
        }
      : undefined;
  return {
    s3: {
      bucket: env.MEDIA_BUCKET,
      region: env.MEDIA_S3_REGION,
      endpoint: env.MEDIA_S3_ENDPOINT,
      credentials:
        env.MEDIA_S3_ACCESS_KEY_ID && env.MEDIA_S3_SECRET_ACCESS_KEY
          ? {
              accessKeyId: env.MEDIA_S3_ACCESS_KEY_ID,
              secretAccessKey: env.MEDIA_S3_SECRET_ACCESS_KEY,
            }
          : undefined,
    },
    cloudfront,
    // CSP: where images load from, and where the browser PUTs uploads.
    deliveryOrigin: cloudfront?.origin ?? endpointOrigin ?? '',
    uploadOrigin:
      endpointOrigin ?? `https://${env.MEDIA_BUCKET}.s3.${env.MEDIA_S3_REGION}.amazonaws.com`,
  };
}

export type MediaConfig = ReturnType<typeof mediaConfig>;

// PostHog (EU) carries analytics and error tracking; off unless a key is set.
const posthogHost = z.url().default('https://eu.i.posthog.com');

// Browser-visible settings; the key is a publishable ingest key, not a secret.
const observabilityEnv = z.object({
  NEXT_PUBLIC_POSTHOG_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_POSTHOG_HOST: posthogHost,
});

type ObservabilityFields = z.infer<typeof observabilityEnv>;

function checkObservability(env: ObservabilityFields & { APP_ENV: string }, ctx: Issues): void {
  if (env.APP_ENV === 'dev') return;
  // Staging may run without them (beta before the accounts exist); production never does.
  if (env.APP_ENV === 'production') {
    if (!env.NEXT_PUBLIC_POSTHOG_KEY)
      ctx.addIssue({
        code: 'custom',
        path: ['NEXT_PUBLIC_POSTHOG_KEY'],
        message: 'required in production',
      });
  }
  if (!env.NEXT_PUBLIC_POSTHOG_HOST.startsWith('https://')) {
    ctx.addIssue({
      code: 'custom',
      path: ['NEXT_PUBLIC_POSTHOG_HOST'],
      message: 'must be https outside dev',
    });
  }
}

// PostHog Cloud serves remote config (JSON, fetched) from a sibling assets host; proxies serve it.
function posthogAssetsOrigin(host: string): string {
  const cloud = host.match(/^https:\/\/(eu|us)\.i\.posthog\.com$/);
  return cloud ? `https://${cloud[1]}-assets.i.posthog.com` : host;
}

function observabilityConfig(env: ObservabilityFields & { APP_ENV: string }) {
  const posthog = env.NEXT_PUBLIC_POSTHOG_KEY
    ? {
        key: env.NEXT_PUBLIC_POSTHOG_KEY,
        host: new URL(env.NEXT_PUBLIC_POSTHOG_HOST).origin,
        // Staging and production share one project for now; this tells them apart.
        environment: env.APP_ENV,
      }
    : undefined;
  return {
    posthog,
    // CSP connect-src: only origins that are actually configured.
    connectOrigins: posthog ? [...new Set([posthog.host, posthogAssetsOrigin(posthog.host)])] : [],
  };
}

export type ObservabilityConfig = ReturnType<typeof observabilityConfig>;

export const appServerEnv = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    APP_ENV: z.enum(['dev', 'staging', 'production']),
    DATABASE_URL: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    // Comma-separated extra trusted origins, e.g. the Expo scheme in dev.
    AUTH_TRUSTED_ORIGINS: z.string().optional(),
    APPLE_CLIENT_ID: optionalSecret,
    APPLE_CLIENT_SECRET: optionalSecret,
    APPLE_APP_BUNDLE_ID: optionalSecret,
    // With APPLE_APP_BUNDLE_ID, names the iOS app in /.well-known/apple-app-site-association.
    APPLE_TEAM_ID: z
      .string()
      .regex(/^[A-Z0-9]{10}$/)
      .optional(),
    // The Android app and its signing certificates (comma-separated SHA-256, AA:BB:…) for
    // /.well-known/assetlinks.json. Unset: the file lists no app and links stay in the browser.
    ANDROID_APP_PACKAGE: z
      .string()
      .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i)
      .optional(),
    ANDROID_CERT_SHA256: z
      .string()
      .regex(/^([0-9A-F]{2}(:[0-9A-F]{2}){31})(\s*,\s*[0-9A-F]{2}(:[0-9A-F]{2}){31})*$/)
      .optional(),
    GOOGLE_CLIENT_ID: optionalSecret,
    GOOGLE_CLIENT_SECRET: optionalSecret,
    // The App Review account (runbooks/environments.md §3): one unguessable address that signs in
    // with this fixed code and is sent no email. Both or neither.
    REVIEW_EMAIL: z.email().optional(),
    REVIEW_CODE: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
    MAIL_FROM: z.string().min(3).default('Robes <hello@byrobes.com>'),
    // Local mail catcher; deployed environments send through SES (ADR-021).
    SMTP_URL: z.url().optional(),
    SES_CONFIGURATION_SET: optionalSecret,
    // Signs one-click unsubscribe links; the same value as the notify worker's unsub/hmac-key.
    UNSUB_HMAC_KEY: z.string().min(32),
    // Forwarded receipts land at <address>@<this> (SES inbound, ADR-021), e.g. in.mail.byrobes.com.
    INBOUND_MAIL_DOMAIN: z
      .string()
      .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)
      .default('in.robes.local'),
    // Cloudflare Turnstile on the public waitlist (SEC-60); optional in dev only.
    TURNSTILE_SECRET_KEY: optionalSecret,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1).optional(),
    // The API user's keys (CDK IdentityStack). ROBES_-prefixed: Vercel reserves the AWS_* names.
    ROBES_AWS_REGION: z
      .string()
      .regex(/^[a-z]{2}-[a-z]+-\d$/)
      .optional(),
    ROBES_AWS_ACCESS_KEY_ID: optionalSecret,
    ROBES_AWS_SECRET_ACCESS_KEY: optionalSecret,
    UPSTASH_REDIS_REST_URL: z.url().optional(),
    UPSTASH_REDIS_REST_TOKEN: optionalSecret,
    ALLOW_PRIVATE_FETCH: z.string().optional(),
    NOTIFY_DEBUG: z.string().optional(),
    JOBS_TRANSPORT_INLINE: z.string().optional(),
    // Dev/e2e only: no seeded drop lands, so specs start from an empty Lookbook whatever the date.
    SEEDS_OFF: z.string().optional(),
    // Dev/e2e only: a stand-in for Nominatim's reverse geocoder, so tests never send coordinates out.
    REVERSE_GEOCODE_URL: z.url().optional(),
    // Only the dev inline worker calls Gemini from the web process; without it the fake is used.
    GEMINI_API_KEY: optionalSecret,
    // The Shop's product catalogue (Channel3). Without it the Shop stays shut, whatever its flag.
    CHANNEL3_API_KEY: optionalSecret,
    // SQS jobs-interactive queue; without it jobs run in-process after the response (dev only).
    JOBS_INTERACTIVE_QUEUE_URL: z.url().optional(),
    // The isolated link fetcher's queue (SEC-40); link imports are refused when deployed without it.
    FETCH_QUEUE_URL: z.url().optional(),
    ...mediaEnv.shape,
    ...observabilityEnv.shape,
  })
  .superRefine((env, ctx) => {
    checkMedia(env, ctx);
    checkObservability(env, ctx);
    const deployed = env.APP_ENV !== 'dev';
    if (deployed && !env.JOBS_INTERACTIVE_QUEUE_URL && env.JOBS_TRANSPORT_INLINE === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['JOBS_INTERACTIVE_QUEUE_URL'],
        message: 'required outside dev',
      });
    }
    if (Boolean(env.UPSTASH_REDIS_REST_URL) !== Boolean(env.UPSTASH_REDIS_REST_TOKEN)) {
      ctx.addIssue({
        code: 'custom',
        path: ['UPSTASH_REDIS_REST_URL'],
        message: 'Upstash needs URL and token (or neither: Postgres counters are used)',
      });
    }
    if (deployed) {
      if (env.REVERSE_GEOCODE_URL) {
        ctx.addIssue({
          code: 'custom',
          path: ['REVERSE_GEOCODE_URL'],
          message: 'deployed environments use Nominatim',
        });
      }
      for (const key of [
        'ROBES_AWS_REGION',
        'ROBES_AWS_ACCESS_KEY_ID',
        'ROBES_AWS_SECRET_ACCESS_KEY',
      ] as const) {
        if (!env[key])
          ctx.addIssue({ code: 'custom', path: [key], message: 'required outside dev' });
      }
      if (env.SMTP_URL) {
        ctx.addIssue({
          code: 'custom',
          path: ['SMTP_URL'],
          message: 'deployed environments send via SES',
        });
      }
    } else if (!env.SMTP_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_URL'],
        message: 'set SMTP_URL (local mail catcher) in dev',
      });
    }
    if (deployed && env.INBOUND_MAIL_DOMAIN.endsWith('.local')) {
      ctx.addIssue({
        code: 'custom',
        path: ['INBOUND_MAIL_DOMAIN'],
        message: 'set the stage inbound domain outside dev',
      });
    }
    if (Boolean(env.TURNSTILE_SECRET_KEY) !== Boolean(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['TURNSTILE_SECRET_KEY'],
        message: 'Turnstile needs the site key and the secret',
      });
    }
    // Optional in every stage (2026-11-03): without it the waitlist relies on its per-IP limit and
    // the signups flag. Set both keys and the check turns on.
    if (Boolean(env.APPLE_CLIENT_ID) !== Boolean(env.APPLE_CLIENT_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: ['APPLE_CLIENT_SECRET'],
        message: 'Apple needs id and secret',
      });
    }
    if (env.APPLE_TEAM_ID && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(env.APPLE_APP_BUNDLE_ID ?? '')) {
      ctx.addIssue({
        code: 'custom',
        path: ['APPLE_APP_BUNDLE_ID'],
        message: 'app links need the iOS bundle id beside the team id',
      });
    }
    if (Boolean(env.ANDROID_APP_PACKAGE) !== Boolean(env.ANDROID_CERT_SHA256)) {
      ctx.addIssue({
        code: 'custom',
        path: ['ANDROID_CERT_SHA256'],
        message: 'Android app links need the package and its certificate fingerprint',
      });
    }
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_CLIENT_SECRET'],
        message: 'Google needs id and secret',
      });
    }
    if (Boolean(env.REVIEW_EMAIL) !== Boolean(env.REVIEW_CODE)) {
      ctx.addIssue({
        code: 'custom',
        path: ['REVIEW_CODE'],
        message: 'the review account needs its address and its code',
      });
    }
    if (env.APP_ENV === 'production') {
      if (!env.BETTER_AUTH_URL.startsWith('https://')) {
        ctx.addIssue({
          code: 'custom',
          path: ['BETTER_AUTH_URL'],
          message: 'must be https in production',
        });
      }
      for (const flag of DEV_ONLY_FLAGS) {
        if (env[flag] !== undefined) {
          ctx.addIssue({ code: 'custom', path: [flag], message: 'not allowed in production' });
        }
      }
    }
  })
  .transform((env) => {
    const aws =
      env.ROBES_AWS_ACCESS_KEY_ID && env.ROBES_AWS_SECRET_ACCESS_KEY
        ? {
            region: env.ROBES_AWS_REGION ?? 'eu-west-1',
            credentials: {
              accessKeyId: env.ROBES_AWS_ACCESS_KEY_ID,
              secretAccessKey: env.ROBES_AWS_SECRET_ACCESS_KEY,
            },
          }
        : null;
    const media = mediaConfig(env);
    return {
      ...env,
      // Every AWS client in the API (SES, S3, SQS) uses these explicitly; null in dev.
      aws,
      mail:
        env.APP_ENV === 'dev'
          ? { transport: 'smtp' as const, url: env.SMTP_URL ?? '', from: env.MAIL_FROM }
          : {
              transport: 'ses' as const,
              region: env.ROBES_AWS_REGION ?? '',
              from: env.MAIL_FROM,
              configurationSet: env.SES_CONFIGURATION_SET,
              credentials: aws?.credentials,
            },
      authTrustedOrigins: [
        new URL(env.BETTER_AUTH_URL).origin,
        ...(env.AUTH_TRUSTED_ORIGINS?.split(',')
          .map((o) => o.trim())
          .filter(Boolean) ?? []),
      ],
      media: {
        ...media,
        s3: { ...media.s3, credentials: media.s3.credentials ?? aws?.credentials },
      },
      observability: observabilityConfig(env),
      // The installed apps that may open this host's links; null keeps links in the browser.
      appLinks: {
        iosAppId:
          env.APPLE_TEAM_ID && env.APPLE_APP_BUNDLE_ID
            ? `${env.APPLE_TEAM_ID}.${env.APPLE_APP_BUNDLE_ID}`
            : null,
        android:
          env.ANDROID_APP_PACKAGE && env.ANDROID_CERT_SHA256
            ? {
                packageName: env.ANDROID_APP_PACKAGE,
                fingerprints: env.ANDROID_CERT_SHA256.split(',').map((f) => f.trim()),
              }
            : null,
      },
      turnstile:
        env.TURNSTILE_SECRET_KEY && env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
          ? { siteKey: env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, secretKey: env.TURNSTILE_SECRET_KEY }
          : null,
    };
  });

export type AppServerEnv = z.infer<typeof appServerEnv>;

// Lambda workers: infra passes the DB URL as a Secrets Manager ARN; local runs pass it directly.
export const workerEnv = z
  .object({
    APP_ENV: z.enum(['dev', 'staging', 'production']),
    DATABASE_URL: z.url().optional(),
    DATABASE_URL_SECRET_ARN: z.string().startsWith('arn:').optional(),
    JOBS_INTERACTIVE_QUEUE_URL: z.url().optional(),
    // inboundFn: the isolated fetcher's queue (SEC-40), which fetches receipt lines' photos.
    FETCH_QUEUE_URL: z.url().optional(),
    // Gemini: a Secrets Manager ARN in AWS; a plain key (or none → offline fake) in dev.
    GEMINI_API_KEY: z.string().min(1).optional(),
    GEMINI_API_KEY_SECRET_ARN: z.string().startsWith('arn:').optional(),
    // The Shop's catalogue (Channel3), for the real pieces a styling job finds: an ARN in AWS, a
    // plain key in dev, or neither (a new piece then stays as Robes wrote it).
    CHANNEL3_API_KEY: z.string().min(1).optional(),
    CHANNEL3_API_KEY_SECRET_ARN: z.string().startsWith('arn:').optional(),
    MEDIA_BUCKET: z.string().min(3).optional(),
    AWS_REGION: z.string().optional(),
    // notifyFn: links, sender, and the unsubscribe signing key (ARN in AWS, plain in dev).
    APP_URL: z.url().optional(),
    MAIL_FROM: z.string().min(3).default('Robes <hello@byrobes.com>'),
    // Replies to the sequence mails (7-day brief delta 1); unset, replies go to MAIL_FROM.
    NOTIFY_REPLY_TO: z.email().optional(),
    SES_CONFIGURATION_SET: optionalSecret,
    SMTP_URL: z.url().optional(),
    UNSUB_HMAC_KEY: z.string().min(32).optional(),
    // inboundFn only; set by infra (dev falls back to the app's default).
    INBOUND_MAIL_DOMAIN: z
      .string()
      .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)
      .optional(),
    UNSUB_HMAC_KEY_SECRET_ARN: z.string().startsWith('arn:').optional(),
    // Expo push access token (enhanced push security): an ARN in AWS, plain or absent in dev.
    EXPO_ACCESS_TOKEN: z.string().min(1).optional(),
    EXPO_ACCESS_TOKEN_SECRET_ARN: z.string().startsWith('arn:').optional(),
    // Local MinIO only (dev), mirroring the app; AWS uses the function role.
    MEDIA_S3_ENDPOINT: z.url().optional(),
    MEDIA_S3_ACCESS_KEY_ID: optionalSecret,
    MEDIA_S3_SECRET_ACCESS_KEY: optionalSecret,
  })
  .superRefine((env, ctx) => {
    if (env.APP_ENV !== 'dev' && (env.SMTP_URL || env.UNSUB_HMAC_KEY || env.EXPO_ACCESS_TOKEN)) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_URL'],
        message: 'SMTP and plain unsubscribe/Expo keys are dev only',
      });
    }
    if (env.APP_ENV !== 'dev' && (env.MEDIA_S3_ENDPOINT || env.MEDIA_S3_ACCESS_KEY_ID)) {
      ctx.addIssue({
        code: 'custom',
        path: ['MEDIA_S3_ENDPOINT'],
        message: 'MinIO settings are dev only',
      });
    }
    if (!env.DATABASE_URL === !env.DATABASE_URL_SECRET_ARN) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'set exactly one of DATABASE_URL or DATABASE_URL_SECRET_ARN',
      });
    }
    if (env.APP_ENV === 'production' && env.DATABASE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'use DATABASE_URL_SECRET_ARN in production',
      });
    }
  });

// Read at handler import time, before the DB-backed context exists.
export const workerErrorEnv = z
  .object({
    APP_ENV: z.enum(['dev', 'staging', 'production']),
    POSTHOG_KEY: z.string().min(1).optional(),
    POSTHOG_HOST: posthogHost,
  })
  .transform((env) =>
    env.POSTHOG_KEY
      ? { key: env.POSTHOG_KEY, host: env.POSTHOG_HOST, environment: env.APP_ENV }
      : undefined,
  );

export type WorkerEnv = z.infer<typeof workerEnv>;

export function parseEnv<T extends z.ZodType>(
  schema: T,
  source: Record<string, string | undefined>,
): z.infer<T> {
  // `KEY=` in an env file (or an empty override) means unset, never an empty value.
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ''));
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')} (${i.message})`);
    throw new Error(`Invalid environment: ${problems.join(', ')}`);
  }
  return result.data;
}
