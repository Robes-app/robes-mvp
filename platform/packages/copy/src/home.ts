// The modular home (legacy 0478e63, Annie's Homepage_Modules) and the onboarding that leads to it
// (splash → name → the first piece → Composing → the deck).
const WORDS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
];
const word = (n: number): string => WORDS[n] ?? String(n);
const Word = (n: number): string => {
  const w = word(n);
  return w.charAt(0).toUpperCase() + w.slice(1);
};
const pieces = (n: number): string => (n === 1 ? 'piece' : 'pieces');

export const home = {
  // H0: the standing question under the greeting.
  echo: 'What are you dressing for today?',
  // The temperature is today's live reading (or the day's range without one).
  weather: (city: string | null, temp: string, condition: string): string =>
    [city, temp, condition].filter(Boolean).join(' · '),
  weatherLabel: 'Today’s weather',
  // The meta line under the greeting (beta's H0), after the conditions' icon: the weekday, the
  // city, the temperature now. Read aloud with the conditions first, as the icon shows them.
  meta: (weekday: string, city: string | null, temp: string | null): string =>
    [weekday, city, temp].filter(Boolean).join(' · '),
  metaSpoken: (condition: string | null, meta: string): string =>
    [condition, meta].filter(Boolean).join(' · '),
  later: 'Later',
  map: {
    title: 'Getting to know you',
    steps: {
      O1: 'Your style',
      O2: 'Your digital twin',
      O3: 'Your wardrobe',
      O4: 'Your first look',
    },
    line: {
      O1: (done: boolean): string => (done ? 'Filed under Style DNA' : 'A brand, a style'),
      O2: (done: boolean): string => (done ? 'Your model is on file' : 'Two photographs'),
      O3: (n: number): string => (n ? `${Word(n)} ${pieces(n)} filed` : 'Nothing filed yet'),
      O4: (done: boolean): string => (done ? 'Built from your own pieces' : 'From your own pieces'),
    },
    done: 'Done',
  },
  o1: {
    eyebrow: 'Next · Style DNA',
    title: 'Your style,',
    titleEm: 'in brief.',
    bodyEmpty: 'A few brands, the styles that feel like you. Every look Robes builds starts there.',
    body: 'A brand, a style. Robes dresses you from there.',
    one: 'Log your style notes',
    rows: { brands: 'Brands', styles: 'Styles' },
    add: '+ Add',
    finish: 'Finish my style',
  },
  o2: {
    eyebrow: 'Next · Your digital twin',
    title: 'Two photographs,',
    titleEm: 'one model of you.',
    body: 'Robes builds your digital twin to model your looks.',
    closeUp: 'Close-up',
    full: 'Full length',
    cta: 'Add photographs',
  },
  o3: {
    eyebrow: 'Next · Your wardrobe',
    empty: 'Your wardrobe starts here.',
    filed: (n: number): string => `${Word(n)} ${pieces(n)} filed.`,
    rest: 'The rest in one go.',
    snap: {
      title: 'Snap several at once',
      line: 'A rail, a pile, a drawer. Robes files each piece.',
    },
    receipt: {
      title: 'Forward a receipt',
      line: 'Send an order email and Robes files what you bought.',
    },
  },
  o4: {
    eyebrow: 'Next · Your first look',
    title: 'Pick a piece,',
    titleEm: 'Robes dresses it.',
    body: 'Robes builds a draft look around it from what you own. Keep it or change it.',
    cta: 'Build the look',
    all: 'All pieces ›',
    pick: (label: string): string => `Build around ${label}`,
  },
  // H1: the receipt strip and one line Robes noticed.
  alerts: {
    label: 'For you',
    receiptFrom: (retailer: string | null, receipts: number): string =>
      receipts === 1
        ? `From your ${retailer ?? 'order'} receipt`
        : `From your ${word(receipts)} receipts`,
    receiptRead: (n: number): string => `${Word(n)} ${pieces(n)} read,`,
    receiptReady: 'ready to check.',
    review: 'Review ›',
    noticed: 'Observations',
  },
  // H3: the strip selects a day; its card sits beneath.
  week: {
    title: 'The week ahead',
    diary: 'Diary ›',
    today: 'Today',
    looks: (n: number): string => ` · ${n} looks`,
    dress: (day: string): string => `Dress ${day}`,
    dressToday: 'Dress today',
    dressLine: 'A look for the day, from the weather and your plans.',
    nothing: 'Nothing filed',
    woreIt: 'Wore it? Tap to log',
    worn: 'Worn ✓',
    open: (name: string): string => `Open ${name}`,
    select: (day: string): string => `Select ${day}`,
  },
  // H4: Saved looks then Suggested.
  saved: 'Saved looks',
  suggested: 'Suggested',
  viewAll: 'View all',
  viewAllMore: 'View all ›',
  lookEyebrow: 'Look',
  aroundYour: (piece: string): string => `Around your ${piece}`,
  fromPrompt: 'From your prompt',
} as const;

// Onboarding, splash to home (handoff 30 Oct): name, identity, styles, brands, colours. Identity
// labels and the colour states are You's own (you.model.presenceOptions, you.style.palette.states).
export const firstRun = {
  backLabel: 'Back',
  backGlyph: '‹',
  progress: (step: number, of: number): string => `Step ${step} of ${of}`,
  eyebrow: 'Getting to know you',
  continue: 'Continue',
  finish: 'Get started',
  name: {
    title: 'What should Robes',
    titleEm: 'call you?',
    label: 'First name',
    placeholder: 'Your first name',
  },
  identity: { title: 'How do you', titleEm: 'identify?' },
  styles: {
    title: 'Which styles',
    titleEm: 'feel like you?',
    love: (style: string): string => `Love ${style}`,
    skip: 'None, just yet',
    // Her eight's cap (style archetypes v2): how many she holds, never as a fraction.
    pick: (n: number): string => `Pick your top 3 · ${n === 0 ? 'none chosen yet' : `${n} chosen`}`,
    // Each of her styles' line under its name (Liberty, 3 Dec).
    line: {
      Classic: 'Good tailoring. Nothing that dates.',
      Minimalist: 'Fewer pieces, better lines.',
      Magpie: 'Vintage, prints and finds from everywhere.',
      Romantic: 'Softness, a print, a little lace.',
      'Off Duty': 'Jeans, a great knit, trainers on purpose.',
      'Avant-Garde': 'Shape first. Rules optional.',
      Modern: 'Clean lines, playful texture, the right bag.',
      Tomboy: 'Menswear, worn her way.',
    } as Readonly<Record<string, string>>,
  },
  brands: { title: 'Any favourite', titleEm: 'brands?' },
  colours: {
    title: 'Colours you',
    titleEm: 'love or avoid.',
    control: (family: string): string => `${family}: love, no view or avoid`,
  },
  // The eight-step flow's capture steps (onboarding PRD and design, 17 Nov), each skippable: each
  // step's skip names where it can be done later (Annie, 18 Dec).
  addMore: 'Add more',
  removePhoto: 'Remove this photo',
  // The camera's pill while her photos are still on their way (Save N waits on the last of them).
  uploaded: (n: number, total: number): string => `${n} of ${total} photos uploaded`,
  // On a thumbnail whose photo couldn't upload: Save N leaves it out.
  notUploaded: 'This photo couldn’t upload',
  // When she chooses a photo that is already in this step: it isn't added twice.
  already: 'Already added, so left out.',
  // 05 Saved looks: each photo saves as its own look.
  looks: {
    title: 'Saved looks',
    titleEm: 'on your phone?',
    sub: 'The mirror selfie you loved, or the screenshots you keep going back to.',
    choose: 'Choose saved looks',
    skip: 'Add to Lookbook, later',
    hint: 'From your photos, or the mirror · Head to toe',
    next: 'Add more, or review when you’re done',
    ready: (n: number): string =>
      n === 1 ? '1 look for your Lookbook' : `${n} looks for your Lookbook`,
    full: 'That’s twelve. Save these, then add more.',
    saved: 'Saved to your Lookbook.',
    savedEm: (n: number): string => `${countWord(n)} new ${n === 1 ? 'look' : 'looks'}.`,
    failed: 'Robes couldn’t save these looks. Try again.',
  },
  // 06 Pieces you love: one photo files one piece, starred.
  pieces: {
    title: 'The pieces',
    titleEm: 'you love most.',
    examples: ['Jacket', 'Knit', 'Jeans', 'Dress', 'Boots', 'Bag'],
    add: 'Add favourite pieces',
    skip: 'Add to Wardrobe, later',
    hint: 'One piece per photo · Lay it flat, hang it up, or find it saved in your phone',
    next: 'Next piece, or review when you’re done',
    ready: (n: number): string =>
      n === 1 ? '1 piece for your Wardrobe' : `${n} pieces for your Wardrobe`,
    full: 'That’s twelve. Save these, then add more.',
    saved: 'In your wardrobe.',
    savedEm: (n: number): string => `${countWord(n)} new ${n === 1 ? 'piece' : 'pieces'}.`,
    failed: 'Robes couldn’t file these pieces. Try again.',
  },
  // Save N, under both cameras.
  save: (n: number): string => `Save ${n}`,
  // 07 Today's outfit: hands on to Home's Capture for today.
  outfit: {
    title: 'Capture what you’re',
    titleEm: 'wearing now.',
    capture: 'Capture today’s outfit',
    skip: 'Capture later',
    today: (date: string): string => `Today · ${date}`,
  },
} as const;

// One to six as words, as the design reads them ("Two new looks."); figures past that.
const COUNT_WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'] as const;
function countWord(n: number): string {
  return COUNT_WORDS[n] ?? String(n);
}

const ordinal = (n: number): string => {
  const rem = n % 100;
  const suffix = rem >= 11 && rem <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
};

// The bell (Front Door design 3k, Felix NotificationsSheet): what waits for her, each line a short
// task with where it leads — no exclamation marks.
export const bell = {
  title: 'Notifications',
  open: 'Notifications',
  // The unread dot is never colour alone: the count lives in the bell's label.
  openNew: (n: number): string => (n > 0 ? `Notifications, ${n} new` : 'Notifications'),
  empty: 'All caught up.',
  dismiss: 'Dismiss',
  dest: {
    twin: 'Digital twin',
    dna: 'Style DNA',
    observations: 'Style DNA',
    receipts: 'Wardrobe',
    diary: 'Diary',
    overnight: 'Lookbook',
  },
  // The onboarding cards (design "Onboarding notifications", 19 Nov).
  twin: 'Create your digital twin',
  dna: (answered: number): string =>
    answered === 0 ? 'Start your Style DNA' : 'Finish your Style DNA',
  observations: 'New observations to review',
  overnight: (weekday: string): string => `See ${weekday}’s look`,
  receipts: (n: number): string => (n === 1 ? '1 receipt to review' : `${n} receipts to review`),
  receiptsLine: (retailers: readonly string[]): string | null => {
    const names = retailers.filter(Boolean).slice(0, 2);
    if (names.length === 0) return null;
    return `From ${names.join(' and ')}`;
  },
  logWear: (weekday: string): string => `Log ${weekday}’s wear`,
  logWearLine: (dayOfMonth: number): string => `Nothing filed for the ${ordinal(dayOfMonth)}`,
} as const;

const look = (n: number): string => (n === 1 ? 'look' : 'looks');

// The OOTD diary home (Front Door design 3a · 3k, plan 2026-11-02): the strip, the day's slot, the
// log sheet, the drawer, the day page, the prompt box's chips and flyout, and day one. `when` is
// the day in words: 'today', else 'on Tuesday'; `dayWord` 'today' or the weekday.
export const diary = {
  today: 'Today',
  strip: {
    label: 'The diary',
    page: (n: number): string =>
      n === 0 ? 'The week before' : n === 1 ? 'This week' : 'The week after',
    day: (label: string, looks: number, worn: boolean): string =>
      `${label}, ${worn ? 'worn' : looks === 0 ? 'free' : `${looks} ${look(looks)} planned`}`,
  },
  // When in the day she wears a look (PRD "Time of day on Home", 15 Dec 2026): the caption under
  // each look on Home and the Diary's day, and the When? drawer it opens.
  time: {
    morning: 'Morning',
    day: 'Day',
    evening: 'Evening',
    change: (time: string, name: string): string => `${time}. Change when you wear ${name}`,
    past: 'When did you wear it?',
    ahead: 'When are you wearing it?',
  },
  slot: {
    open: (name: string): string => `Open ${name}`,
    remove: (name: string, day: string): string => `Take ${name} off ${day}`,
    removed: 'Taken off the day.',
    more: (n: number): string => `+${n}`,
    moreLabel: (n: number, day: string): string => `${n} more ${look(n)} on ${day}; open the day`,
  },
  log: {
    past: 'What did you wear?',
    today: 'What are you wearing?',
    ahead: 'What will you wear?',
  },
  drawer: {
    eyebrow: (dayWord: string, date: string): string => `${dayWord} · ${date}`,
    // The search under the filter row (Front Door PRD rev 3 §4.5): a title or a piece word.
    search: 'Search your looks',
    // The ✓ that applies her picks, while nothing has changed yet.
    done: 'Done',
    scheduled: 'Scheduled',
    adding: 'Adding',
    wears: (n: number): string => (n === 1 ? '1 wear' : `${n} wears`),
    savedOn: (day: string): string => `Saved ${day}`,
    notWorn: 'Not worn yet',
    idle: (day: string): string => `Tap looks to add or take off ${day}`,
    wearOne: (when: string): string => `Wear this look ${when}`,
    wearMany: (n: number, when: string): string => `Wear ${n} looks ${when}`,
    woreOne: (weekday: string): string => `Wore this on ${weekday}`,
    woreMany: (weekday: string): string => `Wore these on ${weekday}`,
    clearDay: (day: string): string => `Clear ${day}`,
    schedule: (n: number): string =>
      n === 0 ? 'Schedule Looks' : `Schedule ${n} ${n === 1 ? 'Look' : 'Looks'}`,
    // Nothing saved yet: First look opens the Lookbook with New look up (Annie, 15 Dec 2026).
    empty: 'No saved looks yet',
    emptyLine: 'A selfie, a screenshot or your pieces',
    firstLook: 'First look',
    added: (n: number, day: string): string =>
      n === 1 ? `Added to ${day}.` : `${n} looks added to ${day}.`,
    changed: (day: string): string => `${day}’s look changed.`,
    worn: (day: string): string => `Filed as worn on ${day}.`,
    cleared: (day: string): string => `${day} cleared.`,
  },
  day: {
    home: 'Home',
    name: 'Name the day',
    // The day card's place chip (design "Diary & Day", 14 Nov).
    place: (city: string): string => `Change where you are that day, now ${city}`,
    addPlace: 'Add a location',
  },
  look: {
    saved: 'Saved look',
    edit: 'Edit look',
    meta: (pieces: number, wears: number, lastWorn: string | null): string =>
      [
        `${pieces} ${pieces === 1 ? 'piece' : 'pieces'}`,
        `${wears} ${wears === 1 ? 'wear' : 'wears'}`,
        lastWorn ? `last worn ${lastWorn}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
  },
  // The prompt box (design 3k): a passive day chip, the place chip with the day's range, the hanger.
  door: {
    today: 'Plan an outfit for today',
    day: (weekday: string): string => `Plan an outfit for ${weekday}`,
    send: 'Send',
    dayChip: (label: string): string => `For ${label}`,
    placeChip: (place: string, range: string | null): string =>
      range ? `${place}, ${range}` : place,
    changePlace: 'Change where you are that day',
    weatherOut: 'Leave the weather out',
    // The outline chip once the weather is out (Front Door PRD rev 3 §4.6); a tap restores it.
    weather: 'Add location & weather',
    weatherBack: 'Bring the weather back',
    pieces: 'Add pieces from your wardrobe',
    piecesOn: (n: number): string => `${n} ${n === 1 ? 'piece' : 'pieces'} to build around`,
    removePieces: 'Remove all pieces',
    removePiece: (label: string): string => `Remove ${label}`,
  },
  place: {
    search: 'Type a city',
    close: 'Close',
    forToday: 'For today only',
    forDay: (day: string): string => `For ${day} only`,
    recent: 'Home and recent',
    cities: 'Cities',
    home: 'Home',
    none: (q: string): string => `No match for “${q}”. Try another spelling.`,
  },
  flyout: {
    eyebrow: 'Add from your wardrobe',
    title: (dayWord: string): string => `Build ${dayWord} around`,
    cancel: 'Cancel',
    search: 'Search your wardrobe',
    all: 'All',
    photograph: 'Photograph one',
    adds: 'Adds straight in',
    idle: 'Tap pieces to add them',
    include: (n: number): string => `Include ${n} ${n === 1 ? 'Piece' : 'Pieces'}`,
    clear: 'Clear pieces',
    pick: (label: string): string => `Include ${label}`,
  },
  // The discs on the day's photo (Felix ActionDisc, design 3a · 3k): into a look, or onto one.
  discs: {
    capture: 'Capture',
    create: 'Create',
    pick: 'Pick',
    swap: 'Swap',
    edit: 'Edit',
    captureLabel: (day: string): string => `Photograph a look for ${day}`,
    createLabel: (day: string): string => `Create a look for ${day}`,
    pickLabel: (day: string): string => `Pick a look for ${day}`,
    swapLabel: (name: string): string => `Swap ${name} for another look`,
    editLabel: (name: string): string => `Edit ${name}`,
    add: 'Add another look',
  },
  // The model on the day's photo (Felix ModelStack · ModelPicker, D10): hidden once her twin stands.
  model: {
    choose: 'Choose your model',
    title: 'Your model',
    own: 'Use my likeness',
    close: 'Close',
  },
  // The five Robes models (plan 2026-11-05), by number, wherever she picks one.
  dayOne: {
    modelPick: (n: number): string => `Model ${n}`,
  },
} as const;

// Home's wardrobe box and the Wardrobe's progress card (PRD "Your wardrobe box", 14 Dec 2026). A
// line is a roman part and an italic part; Liberty's lines are italic alone. The counter is "6 / 15"
// by design (Annie, 14 Dec: the box's one exception to "never a fraction").
const more = (n: number): string => (n === 1 ? 'One more piece.' : `${Word(n)} more pieces.`);
export const wardrobeBox = {
  eyebrow: 'Your wardrobe',
  counter: (count: number, goal: number): string => `${count} / ${goal}`,
  counterSpoken: (count: number, goal: number): string => `${count} of ${goal} pieces`,
  // The Stylist preview's counter.
  previewCounter: 'at 50',
  stages: { look: 'Look', capsule: 'Capsule', occasions: 'Occasions', liberty: 'Stylist' },
  // The stage the line leads to, in italic.
  goal: {
    look: 'Build your first look.',
    capsule: 'Create a capsule wardrobe.',
    occasions: 'Style looks for every occasion.',
  },
  // The roman part: the countdown, or the stage's own words. The start has none: the empty
  // wardrobe's heading says "Start with the basics" (Annie, 18 Dec 2026).
  lead: {
    more,
    capsule: 'Add your staples.',
    occasions: 'At thirty pieces.',
  },
  // From 16 to 49 pieces, one per Wardrobe visit.
  prompts: [
    ['Your going-out shoes.', 'Add them.'],
    ['The bag you save for best.', 'Add it.'],
    ['Worn it once?', 'Add it.'],
    ['Tags still on?', 'Add it.'],
    ['The wedding outfit.', 'Add it.'],
    ['From the back of the wardrobe.', 'Add it.'],
    ['Never worn?', 'It counts.'],
  ] as const,
  styling: 'Liberty is styling your three looks.',
  ready: 'Your three looks are ready.',
  preview: 'Unlock three looks styled by Liberty.',
  previewLabel: 'Stylist, at 50 pieces',
  closePreview: 'Back to your progress',
  openLooks: 'See your three looks',
  stylingLabel: 'Liberty is styling',
};

// A box line (`BoxLine` in @robes/core/wardrobe-box) as its two parts: roman, then italic.
type BoxLineShape =
  | {
      kind: 'stage';
      stage: 'look' | 'capsule' | 'occasions';
      remaining: number | null;
      start: boolean;
    }
  | { kind: 'prompt'; index: number }
  | { kind: 'styling' }
  | { kind: 'ready' };
export function wardrobeBoxLine(line: BoxLineShape): { roman: string | null; italic: string } {
  switch (line.kind) {
    case 'styling':
      return { roman: null, italic: wardrobeBox.styling };
    case 'ready':
      return { roman: null, italic: wardrobeBox.ready };
    case 'prompt': {
      const [roman, italic] = wardrobeBox.prompts[line.index] ?? wardrobeBox.prompts[0];
      return { roman, italic };
    }
    case 'stage': {
      const { stage, remaining, start } = line;
      const roman =
        remaining !== null && !start
          ? more(remaining)
          : start || stage === 'look'
            ? null
            : wardrobeBox.lead[stage];
      return { roman, italic: wardrobeBox.goal[line.stage] };
    }
  }
}
