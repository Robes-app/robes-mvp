import { signToken, verifyToken } from './token';

// Every link an email may send her to through the click redirect (/l/:token). The token names a
// key here, never a URL, so the redirect can only ever land on these pages.
const SITE = 'https://www.byrobes.com';
export const EMAIL_LINKS = {
  trial: `${SITE}/trial`,
  'video-1': `${SITE}/videos/trial/try-1.mp4`,
  'video-2': `${SITE}/videos/trial/try-2.mp4`,
  'video-3': `${SITE}/videos/trial/try-3.mp4`,
  'video-4': `${SITE}/videos/trial/try-4.mp4`,
  'video-5': `${SITE}/videos/trial/try-5.mp4`,
  'video-6': `${SITE}/videos/trial/try-6.mp4`,
} as const;
export type EmailLink = keyof typeof EMAIL_LINKS;

const PURPOSE = 'email-click';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KIND = /^[a-z][a-z_]{0,39}$/;
const isLink = (v: string): v is EmailLink => Object.hasOwn(EMAIL_LINKS, v);

export interface EmailClick {
  userId: string;
  kind: string;
  link: EmailLink;
  url: string;
}

export function signClick(secret: string, userId: string, kind: string, link: EmailLink): string {
  return signToken(secret, PURPOSE, `${userId}~${kind}~${link}`);
}

// Null for anything not minted here: a forged, altered or other-purpose token never redirects.
export function verifyClick(secret: string, token: string): EmailClick | null {
  const subject = verifyToken(secret, PURPOSE, token);
  const [userId, kind, link, ...rest] = subject?.split('~') ?? [];
  if (rest.length || !userId || !kind || !link) return null;
  if (!UUID.test(userId) || !KIND.test(kind) || !isLink(link)) return null;
  return { userId, kind, link, url: EMAIL_LINKS[link] };
}
