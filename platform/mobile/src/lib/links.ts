// Links in emails, push notifications and universal links carry the web's paths
// (robes://looks/ideas/:id, https://…/plan/2026-10-28?from=email), so one URL works everywhere;
// this maps them to native routes. Paths the two apps share (/look/:id, /piece/:id, /you/…,
// /wardrobe/add, /looks/deck/:id, /trip/…) pass through as they are, and a path neither app has
// falls through unchanged to +not-found. Every web page has a row here or a native twin at the
// same path — __tests__/links.test.ts walks app/src/app to keep it so.
const UUID = '([0-9a-f-]{36})';
const DATE = '(\\d{4}-\\d{2}-\\d{2})';

function rule(path: string, to: (m: RegExpMatchArray) => string): [RegExp, typeof to] {
  return [new RegExp(`^${path}$`, 'i'), to];
}

const RULES: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  // Ideas folded into the Lookbook's Suggested tab (web looks/ideas/page.tsx redirects there too).
  rule('/looks/ideas', () => '/looks?tab=suggested'),
  rule(`/looks/ideas/${UUID}`, (m) => `/idea/${m[1]}`),
  rule('/looks/new/photo', () => '/looks/photo'),
  // A new draft opens in the draft sheet (D14).
  rule('/looks/new', () => '/looks/draft/new'),
  rule(`/looks/style/${UUID}`, (m) => `/looks/job/${m[1]}`),
  rule(`/today/looks/${UUID}`, (m) => `/today/look/${m[1]}`),
  rule(`/today/style/${UUID}`, (m) => `/today/job/${m[1]}`),
  // The day page: web /plan/:date, native /day/:date. A malformed date falls to +not-found, as
  // the web 404s it.
  rule(`/plan/${DATE}`, (m) => `/day/${m[1]}`),
  // The Wishlist is a segment of the Wardrobe tab on native; a wish's page is /wish/:id.
  rule('/wardrobe/wishlist', () => '/wardrobe?segment=wishlist'),
  rule('/wardrobe/shop', () => '/wardrobe?segment=shop'),
  rule(`/wardrobe/wishlist/${UUID}`, (m) => `/wish/${m[1]}`),
  // A Shop piece's page, by the catalogue's id: web /wardrobe/shop/:id, native /shop-piece/:id.
  rule('/wardrobe/shop/([A-Za-z0-9_-]{1,64})', (m) => `/shop-piece/${m[1]}`),
  // A piece Robes picked for a look (ProposalDetail): web /look/:id/piece/:key, native /look-piece.
  rule(`/look/${UUID}/piece/([^/]+)`, (m) => `/look-piece/${m[1]}/${m[2]}`),
  rule('/soon/[a-z-]+', () => '/soon'),
  rule('/auth/sign-in', () => '/sign-in'),
  rule('/auth/sign-up', () => '/sign-up'),
];

// The query keys a native screen reads from a link; anything else (from=email, utm_…) is dropped
// so a stray key can't steer a screen.
const KEPT_PARAMS = new Set(['tab', 'to', 'pieceId']);

// A full URL → its app path: Expo Go dev links (exp://host:port/--/you), universal links
// (https://app/looks/…) and the custom scheme (robes://looks/…, where "looks" parses as a host).
function toPath(input: string): string {
  const url = /^[a-z][a-z0-9+.-]*:\/\/(.*)$/i.exec(input);
  if (!url) return input;
  const rest = url[1] ?? '';
  const expo = rest.indexOf('/--/');
  if (expo >= 0) return rest.slice(expo + 3);
  if (/^https?:/i.test(input)) {
    const slash = rest.search(/[/?#]/);
    if (slash < 0) return '/';
    return rest[slash] === '/' ? rest.slice(slash) : `/${rest.slice(slash)}`;
  }
  if (/^exps?:/i.test(input)) return '/';
  return `/${rest.replace(/^\/+/, '')}`;
}

// URLSearchParams is only partly implemented in React Native, so the query is split by hand.
function keptParams(query: string): Array<[string, string]> {
  const kept: Array<[string, string]> = [];
  for (const part of query.split('&')) {
    const [rawKey = '', rawValue = ''] = part.split('=');
    try {
      const key = decodeURIComponent(rawKey);
      if (KEPT_PARAMS.has(key)) kept.push([key, decodeURIComponent(rawValue.replace(/\+/g, ' '))]);
    } catch {
      // A malformed escape is a key Robes never sent; skip it.
    }
  }
  return kept;
}

export function nativePath(pathOrUrl: string): string {
  const path = toPath(pathOrUrl);
  const [beforeHash = ''] = path.split('#');
  const q = beforeHash.indexOf('?');
  const bare = q >= 0 ? beforeHash.slice(0, q) : beforeHash;
  const incoming = q >= 0 ? keptParams(beforeHash.slice(q + 1)) : [];

  let target = `/${bare.replace(/^\/+|\/+$/g, '')}`;
  for (const [re, to] of RULES) {
    const m = target.match(re);
    if (m) {
      target = to(m);
      break;
    }
  }

  const [route = '/', own = ''] = target.split('?');
  const params = own ? own.split('&').map((p) => p.split('=') as [string, string]) : [];
  for (const [key, value] of incoming) {
    if (!params.some(([k]) => k === key)) params.push([key, value]);
  }
  if (!params.length) return route;
  return `${route}?${params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`;
}

// Where sign-in sends her after the code (audit F6): the screen a link was opening, if it's one of
// ours. Only an in-app path ("/look/…"), never another host or scheme; anything else is Home.
export function afterSignIn(next: string | string[] | undefined): string {
  const path = Array.isArray(next) ? next[0] : next;
  if (!path?.startsWith('/') || path.startsWith('//') || path.includes('://')) return '/';
  if (path.startsWith('/sign-in') || path.startsWith('/sign-up') || path.startsWith('/onboarding'))
    return '/';
  return path;
}
