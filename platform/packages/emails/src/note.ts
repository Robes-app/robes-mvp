import { palette } from '@robes/tokens';
import { escapeHtml } from './shell';

// A note from a person at Robes (Liberty's three looks, Annie 15 Dec 2026; canvas "Notifications"
// › Notify-Email): an eyebrow, the heading, her name, the note in paragraphs, the writer's
// signature and role, one ink button. The welcome's type, kept short; no images, since her looks
// are her own photographs and reach her only through signed links in the app (rule 9a).
export interface NoteContent {
  // The inbox preview line after the subject; hidden in the body.
  preheader: string;
  eyebrow: string;
  heading: string;
  // "Chloe," — left out when she has no first name on file.
  greeting?: string | undefined;
  paragraphs: readonly string[];
  signoff: { name: string; role: string };
  cta: { label: string; url: string };
  footer?: string | undefined;
  notice: string;
  unsubUrl: string;
  unsubLabel: string;
  privacyUrl: string;
  privacyLabel: string;
}

const isHttp = (url: string): boolean => /^https?:\/\//.test(url);
const serif = "Cormorant,'Cormorant Garamond',Georgia,'Times New Roman',serif";
const sans = "Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
const label = `font-family:${sans};font-size:10px;letter-spacing:.22em;text-transform:uppercase`;

export function renderNoteEmail(c: NoteContent): { html: string; text: string } {
  const e = escapeHtml;
  const para = (text: string, pad: string) =>
    `<tr><td style="padding:${pad};font-family:${sans};font-size:14px;line-height:1.75;font-weight:300;color:${palette.ink}">${e(text)}</td></tr>`;
  const lines = [...(c.greeting ? [c.greeting] : []), ...c.paragraphs];
  const button = isHttp(c.cta.url)
    ? `<tr><td align="center" style="padding:34px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:${palette.ink};border-radius:100px"><a href="${e(c.cta.url)}" style="display:inline-block;padding:15px 30px;font-family:${sans};font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:${palette.cream50};text-decoration:none">${e(c.cta.label)}</a></td></tr></table></td></tr>`
    : '';
  const footer = c.footer
    ? `<tr><td style="padding:28px 0 0;font-family:${sans};font-size:13px;line-height:1.6;font-weight:300;color:${palette.inkSoft}">${e(c.footer)}</td></tr>`
    : '';
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${e(c.heading)}</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,300;0,400;1,400&amp;family=Inter:wght@300;400&amp;display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:${palette.cream50}">
<span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;mso-hide:all">${e(c.preheader)}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${palette.cream50}"><tr><td align="center" style="padding:40px 18px 40px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:520px">
<tr><td align="center" style="padding:0 0 40px;font-family:${serif};font-size:20px;letter-spacing:.32em;text-transform:uppercase;color:${palette.ink}">Robes</td></tr>
<tr><td style="padding:0 0 12px;${label};color:${palette.roseDeep}">${e(c.eyebrow)}</td></tr>
<tr><td style="font-family:${serif};font-size:40px;line-height:1.1;font-weight:300;color:${palette.ink}">${e(c.heading)}</td></tr>
${lines.map((p, i) => para(p, i === 0 ? '24px 0 0' : '14px 0 0')).join('\n')}
<tr><td style="padding:20px 0 0;font-family:${serif};font-style:italic;font-size:30px;line-height:1.2;color:${palette.ink}">${e(c.signoff.name)}</td></tr>
<tr><td style="padding:4px 0 0;${label};color:${palette.inkSoft}">${e(c.signoff.role)}</td></tr>
${button}
${footer}
<tr><td style="padding:36px 0 0"><div style="height:1px;line-height:1px;font-size:1px;background:${palette.cream300}">&nbsp;</div></td></tr>
<tr><td align="center" style="padding:18px 10px 0;font-family:${sans};font-size:11px;line-height:1.7;color:${palette.inkFaint}">${e(c.notice)}<br><a href="${e(c.unsubUrl)}" style="color:${palette.inkFaint}">${e(c.unsubLabel)}</a> · <a href="${e(c.privacyUrl)}" style="color:${palette.inkFaint}">${e(c.privacyLabel)}</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    c.heading,
    '',
    ...lines.flatMap((p) => [p, '']),
    c.signoff.name,
    c.signoff.role,
    '',
    `${c.cta.label}: ${c.cta.url}`,
    '',
    ...(c.footer ? [c.footer, ''] : []),
    c.notice,
    `${c.unsubLabel}: ${c.unsubUrl}`,
  ].join('\n');
  return { html, text };
}
