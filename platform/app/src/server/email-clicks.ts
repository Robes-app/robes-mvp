import 'server-only';
import { verifiedUserId } from '@robes/db';
import { verifyClick } from '@robes/emails';
import { repos } from './db';
import { env } from './env';
import { logger } from './logger';

// The click redirect (/l/:token): the signed token names who, which email and which link (a key,
// never a URL). Recording is best effort: she always lands on the page, even if the write fails.
// Mail scanners that open links count as clicks too; the dashboard counts people, not opens.
export async function followClick(token: string): Promise<string | null> {
  const click = verifyClick(env.UNSUB_HMAC_KEY, token);
  if (!click) return null;
  try {
    await repos.emailClicks.record(verifiedUserId(click.userId), click);
  } catch (err) {
    logger.error({ err, kind: click.kind, link: click.link }, 'email click not recorded');
  }
  return click.url;
}
