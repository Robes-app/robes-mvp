import { describe, expect, it } from 'vitest';
import {
  EMAIL_LINKS,
  renderEmail,
  renderNoteEmail,
  renderWelcomeEmail,
  signClick,
  signToken,
  signUnsub,
  verifyClick,
  verifyToken,
  verifyUnsub,
} from './index';

const USER = '11111111-1111-4111-8111-111111111111';
const base = {
  heading: 'Your three looks are ready.',
  body: 'Camel coat, worn three ways.',
  notice: 'You asked Robes to keep in touch.',
  unsubUrl: 'https://app.test/unsubscribe?t=x',
  unsubLabel: 'Stop these emails',
  privacyUrl: 'https://app.test/legal/privacy',
  privacyLabel: 'Privacy',
};

describe('renderEmail', () => {
  it('escapes every piece of copy and data', () => {
    const { html } = renderEmail({ ...base, heading: '<script>x</script>', body: 'a & "b"' });
    expect(html).not.toContain('<script>x');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(html).toContain('a &amp; &quot;b&quot;');
  });

  it('keeps only http(s) images, at most three', () => {
    const { html } = renderEmail({
      ...base,
      images: ['javascript:alert(1)', 'https://m/1', 'https://m/2', 'https://m/3', 'https://m/4'],
    });
    expect(html).not.toContain('javascript:');
    expect(html.match(/<img /g)).toHaveLength(3);
  });

  it('has a plain-text twin with the button and the unsubscribe link', () => {
    const { text } = renderEmail({ ...base, cta: { label: 'See the looks', url: 'https://a/b' } });
    expect(text).toContain('See the looks: https://a/b');
    expect(text.trim().endsWith('Stop these emails: https://app.test/unsubscribe?t=x')).toBe(true);
  });
});

describe('renderWelcomeEmail', () => {
  const step = (n: number, title = `Step title ${n}`) => ({
    title,
    url: `https://www.byrobes.com/v/${n}.mp4`,
    image: `https://www.byrobes.com/v/${n}.jpg`,
  });
  const welcome = {
    ...base,
    preheader: 'Watch the first two.',
    heading: 'Welcome to Robes.',
    intro: 'Six short videos.',
    first: { ...step(1), eyebrow: 'Start here · Step 1', line: 'Then add a few pieces.' },
    next: 'Then, when you’re ready',
    watch: 'Watch',
    rest: [2, 3, 4, 5, 6].map((n) => step(n)),
    cta: { label: 'See all six on one page', url: 'https://www.byrobes.com/trial' },
    closing: ['Tell me everything.', 'Thanks for being here early.'],
    signoff: 'Annie',
  };

  it('leads with the first step and lists the rest, each linking its video with its still', () => {
    const { html } = renderWelcomeEmail(welcome);
    expect(html.match(/<img /g)).toHaveLength(6);
    expect(html.indexOf('v/1.jpg')).toBeLessThan(html.indexOf('v/2.jpg'));
    expect(html).toContain('href="https://www.byrobes.com/v/4.mp4"');
    expect(html).toContain('src="https://www.byrobes.com/v/4.jpg"');
    expect(html).toContain('Watch the first two.');
    expect(html).toContain('Thanks for being here early.');
  });

  it('escapes the copy and drops steps that are not http(s)', () => {
    const { html } = renderWelcomeEmail({
      ...welcome,
      intro: '<b>x</b> & "y"',
      first: { ...welcome.first, url: 'javascript:alert(1)' },
      rest: [step(2, 'Tell Robes "your" style'), { ...step(3), image: 'data:image/png;base64,x' }],
    });
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('data:image');
    expect(html).not.toContain('<b>x');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;');
    expect(html).toContain('Tell Robes &quot;your&quot; style');
    expect(html.match(/<img /g)).toHaveLength(1);
  });

  it('has a plain-text twin with every video, the button, her name and the unsubscribe link', () => {
    const { text } = renderWelcomeEmail(welcome);
    expect(text).toContain(
      'Start here · Step 1: Step title 1\nThen add a few pieces.\nhttps://www.byrobes.com/v/1.mp4',
    );
    expect(text).toContain('6. Step title 6\nhttps://www.byrobes.com/v/6.mp4');
    expect(text).toContain('See all six on one page: https://www.byrobes.com/trial');
    expect(text).toContain('\nAnnie\n');
    expect(text.trim().endsWith('Stop these emails: https://app.test/unsubscribe?t=x')).toBe(true);
  });
});

describe('renderNoteEmail', () => {
  const note = {
    ...base,
    preheader: 'They’re in Suggested.',
    eyebrow: 'From your stylist',
    heading: 'Styled for you.',
    greeting: 'Chloe,',
    paragraphs: ['First <b>line</b>.', 'Second line.'],
    signoff: { name: 'Liberty', role: 'Your stylist at Robes' },
    cta: { label: 'See your three looks', url: 'https://app.test/looks?tab=suggested' },
  };

  it('reads as a note: greeting, paragraphs, signature, then the button', () => {
    const { html, text } = renderNoteEmail(note);
    const order = [
      'From your stylist',
      'Styled for you.',
      'Chloe,',
      'Second line.',
      'Liberty',
      'See your three looks',
    ];
    const body = html.slice(html.indexOf('<body'));
    const at = order.map((s) => body.indexOf(s));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html).toContain('First &lt;b&gt;line&lt;/b&gt;.');
    expect(html).not.toContain('<b>line');
    expect(html).not.toContain('<img');
    expect(text).toContain('See your three looks: https://app.test/looks?tab=suggested');
    expect(text).toContain('Stop these emails: https://app.test/unsubscribe?t=x');
  });

  it('leaves out the greeting with no name, and a button that is not http(s)', () => {
    const { html, text } = renderNoteEmail({
      ...note,
      greeting: undefined,
      cta: { label: 'Go', url: 'javascript:alert(1)' },
    });
    expect(text.split('\n')[2]).toBe('First <b>line</b>.');
    expect(html).not.toContain('javascript:');
  });
});

describe('unsubscribe tokens', () => {
  it('round-trips and names exactly one preference', () => {
    const token = signUnsub('secret', USER, 'nudges');
    expect(verifyUnsub('secret', token)).toEqual({ userId: USER, pref: 'nudges' });
  });

  it('rejects another secret, another preference or another user', () => {
    const token = signUnsub('secret', USER, 'nudges');
    expect(verifyUnsub('other', token)).toBeNull();
    expect(verifyUnsub('secret', token.replace('nudges', 'receipts'))).toBeNull();
    expect(
      verifyUnsub('secret', token.replace(USER, '22222222-2222-4222-8222-222222222222')),
    ).toBeNull();
    expect(verifyUnsub('secret', `${token}.x`)).toBeNull();
    expect(verifyUnsub('secret', 'garbage')).toBeNull();
  });
});

describe('purpose tokens', () => {
  it('only verify for the purpose and secret they were minted with', () => {
    const token = signToken('secret', 'waitlist-confirm', USER);
    expect(verifyToken('secret', 'waitlist-confirm', token)).toBe(USER);
    expect(verifyToken('secret', 'something-else', token)).toBeNull();
    expect(verifyToken('other', 'waitlist-confirm', token)).toBeNull();
    expect(verifyToken('secret', 'waitlist-confirm', `${token}x`)).toBeNull();
  });

  it('renders transactional mail without an unsubscribe link', () => {
    const { html, text } = renderEmail({ ...base, unsubUrl: undefined, unsubLabel: undefined });
    expect(html).not.toContain('Stop these emails');
    expect(text).not.toContain('Stop these emails');
  });
});

describe('click tokens', () => {
  it('round-trip to a known page only, for the person and email they were minted for', () => {
    const token = signClick('secret', USER, 'welcome', 'video-3');
    expect(verifyClick('secret', token)).toEqual({
      userId: USER,
      kind: 'welcome',
      link: 'video-3',
      url: EMAIL_LINKS['video-3'],
    });
    expect(verifyClick('other', token)).toBeNull();
    expect(verifyClick('secret', token.replace('video-3', 'video-4'))).toBeNull();
    expect(
      verifyClick('secret', token.replace(USER, '22222222-2222-4222-8222-222222222222')),
    ).toBeNull();
  });

  it('never redirects to a page that is not on the list, even when signed', () => {
    const forged = signToken('secret', 'email-click', `${USER}~welcome~evil-site`);
    expect(verifyClick('secret', forged)).toBeNull();
    const notUser = signToken('secret', 'email-click', 'nobody~welcome~trial');
    expect(verifyClick('secret', notUser)).toBeNull();
    // An unsubscribe token is no click token.
    expect(verifyClick('secret', signUnsub('secret', USER, 'nudges'))).toBeNull();
    expect(verifyClick('secret', 'garbage')).toBeNull();
  });
});
