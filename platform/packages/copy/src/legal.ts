// Terms and Privacy notice, ported from the legacy beta pages (public/terms.html, privacy.html) and
// updated for the platform from docs/data-inventory.md. Founders own the wording: change facts here
// only when the inventory changes.
// Controller, age (18+), governing law (Ireland) and the lawful bases were settled 4 Nov 2026
// (App Store review). The page's layout follows www.byrobes.com's legal pages (numbered sections, a
// contents list, tables for processors and retention), so the two read as one; app.byrobes.com is
// the one copy of the text (7 Dec 2026).

// A body entry is a paragraph, a list, or a table of rows (each row's first cell is its name).
export interface LegalRows {
  rows: readonly (readonly string[])[];
}

export type LegalBlock = string | readonly string[] | LegalRows;

export interface LegalSection {
  // The anchor (`/legal/privacy#keep`) and the contents list's short label.
  id: string;
  nav: string;
  heading: string;
  // Set in the italic serif after the heading.
  headingItalic?: string;
  // Drawn on a card, for the one section a reader should not miss.
  boxed?: boolean;
  body: readonly LegalBlock[];
}

export interface LegalDoc {
  // The browser tab's title.
  metaTitle: string;
  title: string;
  titleItalic: string;
  intro: string;
  sections: readonly LegalSection[];
  contactHeading: string;
  contactLead: string;
  contactNote?: string;
}

const updated = '17 December 2026';

const terms: LegalDoc = {
  metaTitle: 'Robes · Terms of use',
  title: 'Terms of use.',
  titleItalic: 'Short by design.',
  intro: 'The agreement between you and Robes. How we handle your data is in the Privacy notice.',
  sections: [
    {
      id: 'who',
      nav: 'Who we are',
      heading: 'Who we are',
      body: [
        'Robes is run by Robes Technologies Limited, 39 Seapark Road, Clontarf, Dublin D03 R673, Ireland. These terms are the agreement between you and us whenever you use Robes. How we treat your data is in the Privacy notice.',
      ],
    },
    {
      id: 'what',
      nav: 'What Robes is',
      heading: 'What Robes is',
      body: [
        'Robes is a styling service. You share pieces, photos and preferences; Robes creates styling suggestions, imagery and wardrobe notes using automated tools. Suggestions are creative guidance, not professional advice — trust your own eye first.',
      ],
    },
    // Commission is said beside each shop link and explained here (Annie, 3 Dec). Rates vary by
    // retailer, so no rate is stated.
    {
      id: 'shop',
      nav: 'Shopping and commission',
      heading: 'Shopping and commission',
      body: [
        'The pieces you find in the Shop, and the new pieces Robes suggests for a look, come from the product catalogue of Channel3, Inc., a shopping service in the United States that partners with retailers. When you open a shop from Robes, the link goes through Channel3, which records the visit and any purchase you make. If you buy, Robes may earn a commission from the retailer. You pay the retailer’s own price: the commission is never added to it.',
        'What Robes may earn never decides what it suggests or the order you see pieces in. Pieces are chosen for your style, your wardrobe and your budget, and a piece that would earn us nothing is shown just the same.',
        'We are not the seller. Anything you buy is between you and the retailer, under the retailer’s own terms, including prices, delivery, returns and refunds.',
      ],
    },
    {
      id: 'account',
      nav: 'Your account',
      heading: 'Your account',
      body: [
        'You sign in with a one-time code we email you, or with Apple or Google; Robes stores no password. You must be 18 or over to create an account. Keep your email account to yourself, hold one account, and use Robes only for your personal styling. You can stop using Robes at any time, and you can delete your account and data yourself under You › Account.',
      ],
    },
    {
      id: 'content',
      nav: 'Your content',
      heading: 'Your content',
      body: [
        'Photos and text you upload stay yours. You give us permission to process them so we can create your looks, analyses and boards. Don’t upload images you don’t have the right to share, and don’t upload anyone’s face but your own.',
      ],
    },
    {
      id: 'likeness',
      nav: 'Your likeness',
      heading: 'Your likeness,',
      headingItalic: 'your terms',
      boxed: true,
      body: [
        'The model Robes creates from your close-up, and every picture of a look rendered on it, is yours. We claim no ownership of either. Your face is used only to show you your own looks — never in our marketing, never shown to anyone else, never used to train anything — unless you ask us to in writing. Delete your digital twin and your close-up, your model and every picture of a look rendered on it are deleted; delete your account and everything goes with it. Sharing a look is your choice alone: a shared look becomes a page anyone with its link can open. Pictures of your looks are illustrations, not photographs — a piece may not sit on you exactly as it does on the model.',
      ],
    },
    {
      id: 'change',
      nav: 'What can change',
      heading: 'What can change',
      body: [
        'Robes is under active development. Features may change, images occasionally fail to appear, and what Robes creates can be imperfect. We’d genuinely love to hear when something feels off. We may suspend an account that breaks these terms, and we will tell you about any change to the terms that matters.',
      ],
    },
    {
      id: 'responsibility',
      nav: 'Our responsibility',
      heading: 'Our responsibility',
      body: [
        'We are responsible for what the law says we are responsible for, and no more. Nothing in these terms limits a right you have as a consumer where you live.',
      ],
    },
    {
      id: 'law',
      nav: 'Governing law',
      heading: 'Governing law',
      body: [
        'These terms are governed by the laws of Ireland, and the Irish courts settle any dispute about them. If you live elsewhere in the European Union, you keep the protections of your own country’s consumer law.',
      ],
    },
  ],
  contactHeading: 'Contact',
  contactLead: 'Questions or feedback:',
};

// TODO(founders): retention for feedback, the waitlist, notifications and the audit log isn't
// decided (data-inventory.md "Open items"), so this notice states no period for them.
// TODO(founders): PostHog keeps analytics events for the period the plan sets (one to seven years);
// name the number here once the plan is fixed, so the notice states it rather than the criterion.
// TODO(founders): how long database backups (point-in-time recovery) keep deleted data, once fixed.
const privacy: LegalDoc = {
  metaTitle: 'Robes · Privacy notice',
  title: 'Privacy notice.',
  titleItalic: 'Plainly put.',
  intro:
    'What Robes collects, why, who helps run it, and how long it’s kept. Short where it can be; complete where it must be.',
  sections: [
    {
      id: 'who',
      nav: 'Who we are',
      heading: 'Who we are',
      body: [
        'Robes is run by Robes Technologies Limited, 39 Seapark Road, Clontarf, Dublin D03 R673, Ireland. We decide how your data is used, which makes us its controller under European data protection law. Anything about it: hello@byrobes.com.',
      ],
    },
    {
      id: 'collect',
      nav: 'What we collect',
      heading: 'What we collect',
      body: [
        [
          'Your email and name.',
          'What you give Robes to style you: your prompts, your wardrobe pieces, any photos you upload (including the optional close-up under Your digital twin), and the facts you give about your size.',
          'How you use Robes — the pages you open and the actions you take — kept in our own database.',
        ],
        'You sign in with a one-time code we email you, or with Apple or Google, so Robes holds no password. Robes is for adults: you must be 18 or over, and we do not knowingly hold data about anyone younger.',
      ],
    },
    {
      id: 'use',
      nav: 'How it’s used',
      heading: 'How it’s used',
      body: [
        'To run Robes for you: creating looks and analyses, storing your wardrobe and style profile, and making Robes better. We never sell your data and never use it to show you advertising. These services process it for us, on our instructions only:',
        // TODO(founders): Cloudinary's region (the legacy account's setting) once confirmed.
        {
          rows: [
            [
              'Supabase',
              'Your account, wardrobe and style profile, in a Postgres database reachable only through our own servers',
              'EU',
            ],
            ['Vercel', 'Runs the app', 'Dublin'],
            [
              'Amazon Web Services',
              'Runs the app’s background work, and sends our emails (Amazon SES)',
              'Ireland (eu-west-1)',
            ],
            [
              'Amazon S3 and CloudFront',
              'Your photos and your model: private, reaching your screen only through short-lived signed links',
              'Ireland',
            ],
            [
              'Google Gemini',
              'Reads your photos, receipts, sizes, style and prompts and produces your results, only after you agree. Does not use them to improve its models',
              'EU and US',
            ],
            [
              'Cloudinary',
              'Photos from the earlier version of Robes, until they have moved to Amazon S3; then removed',
              '—',
            ],
            ['Expo, Apple and Google', 'Notifications on the phone app', 'Global'],
            [
              'PostHog',
              'Error reports, with email addresses removed; usage counts, Share my looks and screen recordings only if you agree',
              'EU',
            ],
            ['Upstash', 'Rate limits: counts only', 'EU'],
            ['Cloudflare Turnstile', 'Bot checks on the waitlist', 'Global'],
          ],
        },
        'Several of these companies are based in the United States, and some may process your data there. Wherever your data leaves the EU with one of them, the transfer is covered by the European Commission’s Standard Contractual Clauses, or by the EU–US Data Privacy Framework where the provider is certified under it.',
      ],
    },
    // Channel3 is not our processor: its DPA (2 Nov 2026) excludes search queries ("Query Data"),
    // which it keeps, trains on and shows to merchants, and it is the controller of its own click
    // data (privacy policy, 14 Oct 2026). So it is a recipient under its own policy, outside the
    // processor table and the transfer sentence above (Annie, 5 Dec 2026; docs/data-inventory.md).
    // TODO(founders): the notice should still name what covers sending these words to a controller
    // in the US (Channel3's Data Privacy Framework certification, if it has one, or clauses agreed
    // with it). Confirm with Channel3 and the lawyer, then add it here.
    {
      id: 'shop',
      nav: 'The Shop',
      heading: 'The Shop',
      body: [
        'The Shop works differently. When you search it, or Robes finds new pieces for a look, our servers send Channel3, Inc. in the United States the words searched for, whether the pieces are for women, men or anyone, a price limit drawn from your budget, your country and currency, and the names of the brands you listed. Never your name, email or account.',
        'Channel3 decides how it uses these, under its own privacy policy at channel3.ai/privacy: it may use them to improve its service and train its models, and show them to the retailers whose pieces appear, saying they came from Robes. The Shop’s pictures load from Channel3’s servers, which see your IP address, and a shop link you open goes through Channel3, which records the visit, any purchase and your approximate location.',
      ],
    },
    {
      id: 'location',
      nav: 'Your location',
      heading: 'Your location',
      body: [
        'If you allow it, Robes reads your location from your device to dress you for the weather, and for nothing else. It keeps your position only to about a kilometre and replaces it each time it refreshes. Our servers send that rounded position, with nothing else about you, to OpenStreetMap’s Nominatim to name your town, and your town or position to Open-Meteo for the forecast. You can type a town instead, or change or remove it any time under You, and Robes styles you without a forecast if you decline.',
      ],
    },
    {
      id: 'twin',
      nav: 'Your digital twin',
      heading: 'Your digital twin',
      body: [
        'If you add a close-up under Your digital twin, Robes uses it twice. It reads your colouring from it, and it uses it as the reference for your model — a full-length image of you, created from your face in the photograph and from the facts you give (height, size, bust, waist, age). Every look Robes then composes for you is rendered on that model, so the pictures of your looks carry your face. The model image is created by Google Gemini from your close-up and your facts, and it is stored privately on Amazon S3 alongside your wardrobe photographs. Nothing is read from your body in a photograph: your line comes from the facts and the sliders you set, and you can change either at any time.',
        'You can delete your digital twin at any time under You › Your digital twin. That deletes your close-up, your model, the colouring and season read from your close-up, your height, size, bust and waist, and every picture of a look rendered on your model; those looks are drawn again on a Robes model the next time you open them. Your age stays, as it is part of your Style DNA. Deleting your account deletes all of it too. Your looks are seen by no one else unless you share one: a shared look becomes a page anyone with its link can open, until you turn the link off.',
      ],
    },
    {
      id: 'usage',
      nav: 'Usage and recordings',
      heading: 'Usage counts and screen recordings',
      body: [
        'Robes asks before measuring how the app is used in PostHog, and you can change your mind at any time under You › Privacy. Usage counts record which screens you open and what you tap — never your photos, your words or your email. If something in the app breaks, PostHog also records the error so we can fix it.',
        'Share my looks with Robes is a separate yes. With it on, what you ask Robes for and the look it styles are kept in PostHog so we can check the looks and improve them. That includes the pieces in your wardrobe by name, your Style DNA, and the facts you gave: height, size, bust, waist and age. Your photographs are not included. Turn it off under You › Privacy, and nothing new is shared from then on.',
        'Screen recordings are a separate yes again, and record only while Share my looks with Robes is on too. A recording shows Robes as you see it — what you type, your pieces and looks, your photographs and your model — so we can see what went wrong. Your email and your sign-in code are always hidden. A yes given before 16 November 2026, when every word was hidden, does not carry over: the switch under You › Privacy stays off until you turn it on again. Recordings are stored on European servers, are visible only to us, and are never used for advertising.',
      ],
    },
    {
      id: 'storage',
      nav: 'Cookies',
      heading: 'Cookies and your device',
      body: [
        'Robes uses no advertising cookies. On the web, one cookie keeps you signed in. PostHog’s cookie and storage are set only after you agree to usage counts, and are cleared when you withdraw or sign out. Robes also notes on your device whether it has asked for your location, never the location itself. On the phone app, your sign-in is kept in the phone’s secure storage.',
      ],
    },
    {
      id: 'email',
      nav: 'Emails from Robes',
      heading: 'Emails from Robes',
      body: [
        'Robes can email you: when the looks you asked for are ready, the odd note when your wardrobe is ready for more, when a receipt you forwarded has become pieces, and, if you switch it on, a morning cue with the day’s look. The looks-ready note, the receipt note and the morning cue are on until you turn them off; the nudges stay off until you turn them on. You change any of them under You › Notifications, and every email carries a one-click link to stop it. We send them through Amazon SES. There are no tracking pixels: we record that an email was sent, and nothing about whether you opened it.',
      ],
    },
    {
      id: 'receipts',
      nav: 'Receipts you forward',
      heading: 'Receipts you forward',
      body: [
        'If you forward an order confirmation to your own Robes address (yours alone, shown under You › Forward receipts), Robes reads the email to find the pieces in it — their names, brands, colours, prices, sizes and product photographs — and holds them in your Inbox until you look them over. Nothing is filed into your wardrobe without you. The reading is done by Google Gemini, the same model that reads your photographs, and only once you have agreed to it. The email as it arrived is deleted after seven days; its sender and subject are cleared 90 days after you decide on it, and what remains is the pieces it produced, with links to the retailer’s product images. Forward only emails you are happy for Robes to read.',
      ],
    },
    {
      id: 'keep',
      nav: 'How long we keep it',
      heading: 'How long we keep it',
      body: [
        {
          rows: [
            [
              'Account, wardrobe, looks and style profile',
              'For as long as your account exists. Something you remove is deleted for good after 30 days, and everything goes when you delete your account.',
            ],
            [
              'Close-up, model and the pictures of your looks rendered on it',
              'Until you delete your digital twin or your account. A twin you delete is set aside, out of use, for 30 days in case it was a mistake — email us in that time and we will put it back — and is then deleted for good.',
            ],
            ['Location', 'Until you change it or delete your account.'],
            [
              'Forwarded email',
              'Deleted after seven days; its sender and subject are cleared 90 days after you decide on it.',
            ],
            [
              'What Robes asked Google Gemini, and its answer',
              'The text is cleared after 30 days. A record that a request was made, with its cost and counts but never your words, is kept for 13 months.',
            ],
            ['A download of your data', 'Seven days.'],
            ['Server logs', '14 days.'],
            [
              'Usage counts and screen recordings',
              'Only if you agreed: kept by PostHog for the period our plan sets, and deleted with your account.',
            ],
            [
              'Share my looks',
              'What you asked and what Robes styled is cleared from PostHog after 30 days. A record that a request was made, with its cost, timing and counts but never your words, is kept with the usage counts above.',
            ],
            ['A look you share', 'Until you turn the link off.'],
          ],
        },
      ],
    },
    {
      id: 'basis',
      nav: 'Legal basis',
      heading: 'The legal basis',
      body: [
        {
          rows: [
            [
              'Contract',
              'Running Robes for you: your account, wardrobe, looks, style profile, the emails that are part of the service, and the Shop’s searches you ask for.',
            ],
            [
              'Consent',
              'Google Gemini reading your photos, receipts, sizes, style and prompts; your close-up and the model drawn from it; your location; usage counts; Share my looks with Robes; screen recordings; and the optional emails. You give it in the app and can withdraw it there at any time; deleting your digital twin withdraws your consent to it.',
            ],
            [
              'Legitimate interest',
              'Keeping Robes working, secure and clear, and making it better: how you use Robes in our own database, error reports, rate limits and server logs. You can object to any of these.',
            ],
          ],
        },
      ],
    },
    {
      id: 'rights',
      nav: 'Your rights',
      heading: 'Your rights',
      body: [
        'You can see, correct, download or delete what Robes holds about you, take it to another service, ask us to limit how we use it, object to how it is used, or withdraw consent — in the app or by email — and we answer within a month. You can also complain to the Data Protection Commission, Ireland’s regulator, at dataprotection.ie.',
      ],
    },
    {
      id: 'choices',
      nav: 'Your choices',
      heading: 'Your choices',
      body: [
        'The close-up is optional — every step that asks for a photograph can be skipped, and a model can be drawn from your facts alone. You can delete your digital twin, or update or remove wardrobe pieces, at any time. Under You › Account you can download everything you have given Robes, and you can delete your account and data; that includes what PostHog holds about you. Email us if you would rather we did it.',
      ],
    },
  ],
  contactHeading: 'Questions about your data',
  contactLead: 'Write to us at',
  contactNote: 'A person reads every message.',
};

export const legal = {
  kicker: `Legal · last updated ${updated}`,
  contents: 'On this page',
  docs: { terms, privacy },
} as const;
