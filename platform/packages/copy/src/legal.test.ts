import { describe, expect, it } from 'vitest';
import { shell } from './index';
import { legal } from './legal';

describe('legal docs', () => {
  it('carries the date the text was last updated', () => {
    expect(legal.kicker).toContain('18 December 2026');
  });

  it.each(Object.entries(legal.docs))(
    '%s gives every section a unique anchor and a label',
    (_, doc) => {
      const ids = doc.sections.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain('contact');
      for (const s of doc.sections) {
        expect(s.id).toMatch(/^[a-z]+$/);
        expect(s.nav).not.toBe('');
      }
    },
  );

  it.each(Object.entries(legal.docs))('%s has real sections, not the placeholder', (_, doc) => {
    expect(doc.title).not.toBe('');
    expect(doc.sections.length).toBeGreaterThan(2);
    for (const s of doc.sections) {
      expect(s.heading).not.toBe('');
      expect(s.body.length).toBeGreaterThan(0);
    }
    expect(JSON.stringify(doc)).not.toContain(shell.soon.title);
  });

  it('names the platform’s processors, not the legacy ones', () => {
    const privacy = JSON.stringify(legal.docs.privacy);
    for (const name of ['Amazon SES', 'Vercel', 'Supabase', 'Google Gemini', 'PostHog'])
      expect(privacy).toContain(name);
    for (const gone of [
      'Resend',
      'Airtable',
      'Anthropic',
      'Passwords are never',
      'full-length photograph',
    ])
      expect(privacy).not.toContain(gone);
  });

  it('names the controller, the age and the governing law', () => {
    const { terms, privacy } = legal.docs;
    for (const doc of [terms, privacy])
      expect(JSON.stringify(doc)).toContain('Robes Technologies Limited');
    const t = JSON.stringify(terms);
    expect(t).toContain('18 or over');
    expect(t).toContain('laws of Ireland');
    const likeness = terms.sections.find((s) => s.id === 'likeness');
    expect(`${likeness?.heading} ${likeness?.headingItalic}`).toBe('Your likeness, your terms');
  });

  // Commission is explained in the terms (and said beside each shop link); Channel3 is named in
  // both documents as a recipient (Annie, 3 Dec).
  it('discloses commission through Channel3 in the terms, and Channel3 in the privacy notice', () => {
    const t = JSON.stringify(legal.docs.terms);
    expect(t).toContain('Shopping and commission');
    expect(t).toContain('Channel3, Inc.');
    expect(JSON.stringify(legal.docs.privacy)).toContain('Channel3, Inc.');
    expect(t).toContain('may earn a commission');
    expect(t).toContain('We are not the seller');
  });

  // Channel3's DPA leaves out search queries and its own click data, so it is not our processor and
  // its transfers are not ours to cover (Annie, 5 Dec 2026).
  it('treats Channel3 as a recipient under its own policy, not a processor under our clauses', () => {
    const { sections } = legal.docs.privacy;
    const how = sections.find((s) => s.id === 'use');
    if (!how) throw new Error('missing How it’s used');
    const transfers = how.body.find(
      (b) => typeof b === 'string' && b.includes('Standard Contractual Clauses'),
    );
    expect(transfers).toBeDefined();
    expect(transfers).not.toContain('Channel3');
    const table = how.body.find((b) => typeof b === 'object' && 'rows' in b);
    if (!table || typeof table !== 'object' || !('rows' in table))
      throw new Error('missing processors');
    expect(table.rows.some((r) => r.join(' ').includes('Channel3'))).toBe(false);
    const shop = JSON.stringify(sections.find((s) => s.id === 'shop'));
    expect(shop).toContain('Channel3, Inc.');
    expect(shop).toContain('its own privacy policy');
    expect(shop).toContain('train its models');
    expect(shop).toContain('retailers whose pieces appear');
    // Channel3 sees her IP address, so the notice never says it can't tell who she is.
    expect(shop).not.toContain('never who you are');
    expect(shop).toContain('Never your name, email or account');
  });

  it('says what the inventory says about recordings, Gemini consent and the device', () => {
    const privacy = JSON.stringify(legal.docs.privacy);
    // Recordings show her photographs since 26 Nov 2026; only email and the sign-in code are hidden.
    expect(privacy).not.toContain(
      'Your photos, your email and your sign-in code are always hidden',
    );
    expect(privacy).toContain('Your email and your sign-in code are always hidden');
    expect(privacy).toContain(
      'Google Gemini reading your photos, receipts, sizes, style and prompts',
    );
    expect(privacy).toContain('Share my looks with Robes; screen recordings');
    expect(privacy).toContain('no advertising cookies');
    expect(privacy).toContain('limit how we use it');
    expect(privacy).toContain('take it to another service');
  });

  it('states retention, the legal basis, transfers and the regulator', () => {
    const privacy = JSON.stringify(legal.docs.privacy);
    for (const heading of [
      'Your location',
      'How long we keep it',
      'The legal basis',
      'Your rights',
    ])
      expect(privacy).toContain(heading);
    expect(privacy).toContain('Standard Contractual Clauses');
    expect(privacy).toContain('Data Protection Commission');
  });

  it('carries no beta wording and no under-18 age', () => {
    for (const doc of Object.values(legal.docs)) {
      const text = JSON.stringify(doc);
      expect(text).not.toMatch(/\bbeta\b/i);
      expect(text).not.toContain('at least 16');
    }
  });
});
