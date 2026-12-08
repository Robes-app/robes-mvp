import { palette } from '@robes/tokens';
import { escapeHtml } from './shell';

// Annie's welcome (8 Dec 2026, direction B on the "Robes welcome email directions" canvas):
// a centred heading, six video tiles three across, one ink button, her closing note and name.
// Its own layout because it is the one letter in the sequence; every other email stays on renderEmail.
export interface WelcomeTile {
  eyebrow: string;
  title: string;
  // The step's video; the whole tile links to it.
  url: string;
  // A still from the video, 9:16.
  image: string;
}

export interface WelcomeContent {
  // The inbox preview line after the subject; hidden in the body.
  preheader: string;
  heading: string;
  subhead: string;
  tiles: readonly WelcomeTile[];
  cta: { label: string; url: string };
  closing: string;
  signoff: string;
  notice: string;
  unsubUrl: string;
  unsubLabel: string;
  privacyUrl: string;
  privacyLabel: string;
}

const isHttp = (url: string): boolean => /^https?:\/\//.test(url);
const serif = "Cormorant,'Cormorant Garamond',Georgia,'Times New Roman',serif";
// Inter where the client loads web fonts (Apple Mail); Helvetica Neue's light cut elsewhere on Apple.
const sans = "Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
const PER_ROW = 3;

export function renderWelcomeEmail(c: WelcomeContent): { html: string; text: string } {
  const e = escapeHtml;
  const tiles = c.tiles.filter((t) => isHttp(t.url) && isHttp(t.image));
  const rows: WelcomeTile[][] = [];
  for (let i = 0; i < tiles.length; i += PER_ROW) rows.push(tiles.slice(i, i + PER_ROW));
  const tile = (t: WelcomeTile) =>
    `<td width="33%" valign="top" style="width:33%;padding:0 6px 26px"><a href="${e(t.url)}" style="text-decoration:none;color:${palette.ink};display:block">` +
    `<img src="${e(t.image)}" width="168" alt="${e(t.title)}" style="display:block;width:100%;max-width:168px;height:auto;border:1px solid ${palette.cream300};border-radius:10px">` +
    `<span style="display:block;padding:10px 0 0;font-family:${sans};font-size:9px;letter-spacing:.22em;text-transform:uppercase;color:${palette.roseDeep}">${e(t.eyebrow)}</span>` +
    `<span style="display:block;padding:4px 0 0;font-family:${serif};font-size:18px;line-height:1.2;color:${palette.ink}">${e(t.title)}</span>` +
    `</a></td>`;
  const grid = rows
    .map(
      (row) =>
        `<tr>${row.map(tile).join('')}${'<td width="33%" style="width:33%"></td>'.repeat(PER_ROW - row.length)}</tr>`,
    )
    .join('');
  const button = isHttp(c.cta.url)
    ? `<tr><td align="center" style="padding:14px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:${palette.ink};border-radius:100px"><a href="${e(c.cta.url)}" style="display:inline-block;padding:15px 30px;font-family:${sans};font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:${palette.cream50};text-decoration:none">${e(c.cta.label)}</a></td></tr></table></td></tr>`
    : '';
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${e(c.heading)}</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,300;0,400;1,400&amp;family=Inter:wght@300;400&amp;display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:${palette.cream50}">
<span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;mso-hide:all">${e(c.preheader)}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${palette.cream50}"><tr><td align="center" style="padding:40px 14px 40px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px">
<tr><td align="center" style="padding:0 0 40px;font-family:${serif};font-size:20px;letter-spacing:.32em;text-transform:uppercase;color:${palette.ink}">Robes</td></tr>
<tr><td align="center" style="padding:0 12px;font-family:${serif};font-size:40px;line-height:1.1;font-weight:300;color:${palette.ink}">${e(c.heading)}</td></tr>
<tr><td align="center" style="padding:10px 12px 34px;font-family:${serif};font-style:italic;font-size:20px;line-height:1.4;color:${palette.inkSoft}">${e(c.subhead)}</td></tr>
<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${grid}</table></td></tr>
${button}
<tr><td align="center" style="padding:40px 20px 0;font-family:${sans};font-size:14px;line-height:1.75;font-weight:300;color:${palette.ink}">${e(c.closing)}</td></tr>
<tr><td align="center" style="padding:10px 0 0;font-family:${serif};font-style:italic;font-size:30px;line-height:1.2;color:${palette.ink}">${e(c.signoff)}</td></tr>
<tr><td style="padding:36px 0 0"><div style="height:1px;line-height:1px;font-size:1px;background:${palette.cream300}">&nbsp;</div></td></tr>
<tr><td align="center" style="padding:18px 10px 0;font-family:${sans};font-size:11px;line-height:1.7;color:${palette.inkFaint}">${e(c.notice)}<br><a href="${e(c.unsubUrl)}" style="color:${palette.inkFaint}">${e(c.unsubLabel)}</a> · <a href="${e(c.privacyUrl)}" style="color:${palette.inkFaint}">${e(c.privacyLabel)}</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    c.heading,
    c.subhead,
    '',
    ...tiles.map((t) => `${t.eyebrow}: ${t.title}\n${t.url}`),
    '',
    `${c.cta.label}: ${c.cta.url}`,
    '',
    c.closing,
    '',
    c.signoff,
    '',
    c.notice,
    `${c.unsubLabel}: ${c.unsubUrl}`,
  ].join('\n');
  return { html, text };
}
