import { palette } from '@robes/tokens';
import { escapeHtml } from './shell';

// Annie's welcome (8 Dec 2026, direction C "Start here" on the "Robes welcome email directions"
// canvas): step 1 as a hero card, the other steps as rows, one ink button, her note and name.
// Its own layout because it is the one letter in the sequence; every other email stays on renderEmail.
export interface WelcomeStep {
  title: string;
  // The step's video; the whole card or row links to it.
  url: string;
  // A still from the video, 9:16.
  image: string;
}

export interface WelcomeContent {
  // The inbox preview line after the subject; hidden in the body.
  preheader: string;
  heading: string;
  intro: string;
  // The first step leads, with its eyebrow and a line under its title.
  first: WelcomeStep & { eyebrow: string; line: string };
  // The label over the rest, and the word on each row's link.
  next: string;
  watch: string;
  rest: readonly WelcomeStep[];
  cta: { label: string; url: string };
  closing: readonly string[];
  signoff: string;
  notice: string;
  unsubUrl: string;
  unsubLabel: string;
  privacyUrl: string;
  privacyLabel: string;
}

const isHttp = (url: string): boolean => /^https?:\/\//.test(url);
const ok = (s: WelcomeStep): boolean => isHttp(s.url) && isHttp(s.image);
const serif = "Cormorant,'Cormorant Garamond',Georgia,'Times New Roman',serif";
// Inter where the client loads web fonts (Apple Mail); Helvetica Neue's light cut elsewhere on Apple.
const sans = "Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
const label = `font-family:${sans};font-size:10px;letter-spacing:.22em;text-transform:uppercase`;
// A play triangle drawn with borders: it shows in every mail client and never turns into an emoji.
const play = (colour: string) =>
  `<span style="display:inline-block;width:0;height:0;border-top:4px solid transparent;border-bottom:4px solid transparent;border-left:7px solid ${colour};margin:0 7px 1px 0;vertical-align:middle"></span>`;

export function renderWelcomeEmail(c: WelcomeContent): { html: string; text: string } {
  const e = escapeHtml;
  const first = ok(c.first) ? c.first : null;
  const rest = c.rest.filter(ok);
  const hero = first
    ? `<tr><td style="padding:30px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${palette.white};border:1px solid ${palette.cream300};border-radius:14px"><tr>
<td width="150" valign="middle" style="padding:14px;width:150px"><a href="${e(first.url)}"><img src="${e(first.image)}" width="150" alt="${e(first.title)}" style="display:block;width:150px;height:auto;border-radius:10px"></a></td>
<td valign="middle" style="padding:14px 18px 14px 6px"><a href="${e(first.url)}" style="text-decoration:none;color:${palette.ink};display:block">
<span style="display:block;${label};color:${palette.roseDeep}">${e(first.eyebrow)}</span>
<span style="display:block;padding:10px 0 0;font-family:${serif};font-size:26px;line-height:1.15;color:${palette.ink}">${e(first.title)}</span>
<span style="display:block;padding:10px 0 0;font-family:${serif};font-style:italic;font-size:17px;line-height:1.4;color:${palette.inkSoft}">${e(first.line)}</span>
<span style="display:block;padding:16px 0 0;${label};color:${palette.ink}">${play(palette.ink)}${e(c.watch)}</span>
</a></td></tr></table></td></tr>`
    : '';
  const rows = rest
    .map(
      (s, i) =>
        `<tr><td style="border-bottom:1px solid ${palette.cream300}"><a href="${e(s.url)}" style="text-decoration:none;color:${palette.ink};display:block"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
<td width="36" style="padding:10px 0;width:36px"><img src="${e(s.image)}" width="36" alt="" style="display:block;width:36px;height:auto;border-radius:5px"></td>
<td width="28" style="padding:0 0 0 14px;width:28px;font-family:${serif};font-size:16px;color:${palette.roseDeep}">${i + 2}</td>
<td style="font-family:${serif};font-size:17px;line-height:1.3;color:${palette.ink}">${e(s.title)}</td>
<td align="right" style="padding:0 0 0 10px;white-space:nowrap;font-family:${sans};font-size:9px;letter-spacing:.16em;text-transform:uppercase;color:${palette.ink}">${play(palette.ink)}${e(c.watch)}</td>
</tr></table></a></td></tr>`,
    )
    .join('');
  const list = rows
    ? `<tr><td style="padding:34px 0 10px;${label};color:${palette.inkSoft}">${e(c.next)}</td></tr>
<tr><td style="border-top:1px solid ${palette.cream300}"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${rows}</table></td></tr>`
    : '';
  const button = isHttp(c.cta.url)
    ? `<tr><td align="center" style="padding:36px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:${palette.ink};border-radius:100px"><a href="${e(c.cta.url)}" style="display:inline-block;padding:15px 30px;font-family:${sans};font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:${palette.cream50};text-decoration:none">${e(c.cta.label)}</a></td></tr></table></td></tr>`
    : '';
  const body = (text: string, pad: string) =>
    `<tr><td style="padding:${pad};font-family:${sans};font-size:14px;line-height:1.75;font-weight:300;color:${palette.ink}">${e(text)}</td></tr>`;
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${e(c.heading)}</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,300;0,400;1,400&amp;family=Inter:wght@300;400&amp;display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:${palette.cream50}">
<span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;mso-hide:all">${e(c.preheader)}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${palette.cream50}"><tr><td align="center" style="padding:40px 18px 40px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:520px">
<tr><td align="center" style="padding:0 0 40px;font-family:${serif};font-size:20px;letter-spacing:.32em;text-transform:uppercase;color:${palette.ink}">Robes</td></tr>
<tr><td style="font-family:${serif};font-size:40px;line-height:1.1;font-weight:300;color:${palette.ink}">${e(c.heading)}</td></tr>
${body(c.intro, '14px 0 0')}
${hero}
${list}
${button}
${c.closing.map((p, i) => body(p, i === 0 ? '40px 0 0' : '14px 0 0')).join('\n')}
<tr><td style="padding:8px 0 0;font-family:${serif};font-style:italic;font-size:30px;line-height:1.2;color:${palette.ink}">${e(c.signoff)}</td></tr>
<tr><td style="padding:36px 0 0"><div style="height:1px;line-height:1px;font-size:1px;background:${palette.cream300}">&nbsp;</div></td></tr>
<tr><td align="center" style="padding:18px 10px 0;font-family:${sans};font-size:11px;line-height:1.7;color:${palette.inkFaint}">${e(c.notice)}<br><a href="${e(c.unsubUrl)}" style="color:${palette.inkFaint}">${e(c.unsubLabel)}</a> · <a href="${e(c.privacyUrl)}" style="color:${palette.inkFaint}">${e(c.privacyLabel)}</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    c.heading,
    '',
    c.intro,
    '',
    ...(first ? [`${first.eyebrow}: ${first.title}`, first.line, first.url, ''] : []),
    ...(rest.length ? [c.next, ...rest.map((s, i) => `${i + 2}. ${s.title}\n${s.url}`), ''] : []),
    `${c.cta.label}: ${c.cta.url}`,
    '',
    ...c.closing.flatMap((p) => [p, '']),
    c.signoff,
    '',
    c.notice,
    `${c.unsubLabel}: ${c.unsubUrl}`,
  ].join('\n');
  return { html, text };
}
