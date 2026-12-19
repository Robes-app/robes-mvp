import { SEASON_LABELS } from './seasons';
import { countWord } from './words';

// The camera's line wherever a piece is photographed (Capture PRD 3c).
const ONE_PIECE_HINT = 'One piece per photo · Lay it flat or hang it up';

export const wardrobe = {
  // The tab's name, as the other tabs' headers (Annie, 16 Dec: "Your wardrobe" twice with the box).
  title: 'Wardrobe',
  newPiece: 'New piece',
  reading: 'Robes is reading this piece…',
  noPieceFound: 'Robes couldn’t see a piece in this photo.',
  // Audit F3: read the photo again (naming it by hand is the Name row).
  readAgain: 'Try again',
  readAgainLabel: (name: string): string => `Read ${name} again`,
  // The empty wardrobe (Front Door PRD rev 3 §7.2): the onboarding's pieces, one line, one door
  // (Annie, 18 Dec 2026).
  empty: {
    title: 'Start with the basics',
    body: 'Add a photo, a link or a receipt',
    action: 'Add pieces',
  },
  deleted: 'Piece removed.',
  undo: 'Undo',
  // The header's tabs (Front Door PRD rev 3 §7.1): Owned · Wishlist · Shop (shut until its flag is on). The
  // list under Owned is still "Pieces"; Inbox names the receipts.
  segments: {
    pieces: 'Pieces',
    wardrobe: 'Wardrobe',
    owned: 'Owned',
    wishlist: 'Wishlist',
    shop: 'Shop',
    inbox: 'Inbox',
  },
  removePiece: (label: string): string => `Remove ${label}`,
  deletePiece: (label: string): string => `Delete ${label}`,
  photoAlt: (label: string): string => `Photo of ${label}`,
  wishlistEmpty: {
    title: 'Nothing on your wishlist',
    body: 'Save the pieces you love and try them on with your wardrobe',
  },
  piece: {
    back: 'Wardrobe',
    label: 'Name',
    brand: 'Brand',
    color: 'Colour',
    size: 'Size',
    notes: 'Notes',
    save: 'Save changes',
    saving: 'Saving…',
    saved: 'Saved.',
    remove: 'Remove from wardrobe',
    stylePiece: 'Style this piece',
    // The sparkle's box on her piece (Style a piece → draft look, handoff 24 Nov): the piece as a
    // chip over the sources and her words; sent empty, the piece is the request.
    style: {
      placeholder: 'Style it for…',
      // "{Category} · {Brand}", or the category alone.
      sub: (category: string, brand: string | null | undefined): string =>
        brand?.trim() ? `${category} · ${brand.trim()}` : category,
      // Her line in the thread when she sends nothing; the name as `anchorName` gives it.
      prompt: (name: string): string => `Style my ${name}`,
      close: 'Close',
    },
    // The record door leads with the photograph (legacy bc56305): the name carries a pencil
    // and the brand is its own tappable line, empty or not.
    addBrand: 'Add the brand',
    // Robes named the house from the design, not a label it could read.
    brandCheck: 'Robes named this brand from the design. Check it.',
    // The pill on the record's photograph (legacy rb-pc-rephoto); with no photo, it adds one.
    changePhoto: 'Replace photo',
    rotatePhoto: 'Rotate photo',
    addPhoto: 'Add a photo',
    // The disc on the photograph opens the piece camera, the Add pieces camera taking one photo
    // (Annie, 19 Nov: the twin's disc, never the legacy picker).
    camera: {
      title: 'Photograph the piece',
      hint: ONE_PIECE_HINT,
      close: 'Back to the piece',
      photos: 'Choose from your photos',
      shutter: 'Take photo',
      review: 'Review your photo',
      reviewNote: '',
      back: 'Back to the piece',
      retake: 'Retake',
      another: 'Another',
      use: 'Use photo',
      denied: 'Allow the camera in your settings to take a photo here.',
      failed: 'That photo didn’t upload. Try it again.',
    },
    // The record's sections (legacy Piece_Sheet 01): every fact is a row, a tap opens its drawer.
    sections: {
      piece: 'The piece',
      // Colour and material share one section (design "Colour & material, one section").
      colour: 'Colour & material',
      wearing: 'Wearing',
      fit: 'Fit & notes',
      wears: 'Wears',
      looks: (n: number): string => (n === 1 ? 'In one look' : `In ${n} looks`),
      noLooks: 'Not in a look yet',
      noLooksHint: 'Build a look and it files here.',
    },
    // The Category drill (wardrobe_taxonomy). The sheet calls its third level "item type"; she
    // reads "type", because nothing in Robes is an item.
    taxonomy: {
      justThis: (l2: string): string => `Just ${l2.toLowerCase()}`,
    },
    rows: {
      category: 'Category',
      colour: 'Colour',
      extra: 'Additional colours',
      print: 'Print',
      material: 'Material',
      // The four seasons (D12); none filed reads Year round.
      season: 'Seasons',
      wearFor: 'Tags',
      size: 'Size',
      price: 'Price',
      notes: 'Notes',
      // The one feature that makes the piece itself ("Strong padded shoulder"): Robes reads it
      // from her photograph, she can put it her way, and drawn looks keep it.
      detail: 'Detail',
      // Where its hem falls, hers to set (plan 2026-12-08-piece-length); drawn looks keep it.
      length: 'Length',
      // A wish's retailer, where an owned piece reads Brand (Front Door PRD rev 3 §7.3).
      shop: 'Shop',
      // The Wearing tab's record rows (§7.3): "8 times · last 27 Oct", "3".
      worn: 'Worn',
      inLooks: 'In looks',
    },
    // The page's tabs (PRD rev 3 §7.3): PIECE · COLOUR · WEARING.
    tabs: { piece: 'Piece', colour: 'Colour', wearing: 'Wearing' },
    // Delete piece (PRD §7.3, plan R14): an outline button, asked first; Undo still follows.
    delete: 'Delete piece',
    deleteTitle: 'Delete this piece?',
    deleteBody: 'It will be removed from your wardrobe and from any looks it’s in.',
    deleteConfirm: 'Delete',
    cancel: 'Cancel',
    // A wish's page (§7.3): the same anatomy, Bought and Delete piece at the foot.
    openShop: 'Open the shop page',
    // What a row says when there is nothing filed yet — a door, not a blank.
    add: 'Add',
    // A row that is a fact with nothing to say yet (a wish's Wear it for, In looks).
    none: '—',
    // Robes' read on this row is a guess she should look at (until she touches it).
    check: 'Check',
    saveField: 'Save',
    done: 'Done',
    // The stats strip under the name.
    stats: { worn: 'Worn', lastWorn: 'Last worn', inLooks: 'In looks', never: 'Not yet' },
    wears: {
      none: 'Not yet. The counter starts the first day you wear it.',
      openDay: (date: string): string => `Open ${date}`,
      undated: (n: number): string =>
        n === 1
          ? 'One wear counted before Robes kept the dates.'
          : `${n} wears counted before Robes kept the dates.`,
    },
    extraHint: 'Buttons, trims, a second colour in the weave. Tap as many as there are.',
  },
  // The colour model on a piece (legacy f3e5b5b): one shade, up to three more, a print.
  colour: {
    title: 'Colour',
    notSet: 'Not set',
    change: 'Change colour',
    done: 'Done',
    main: 'Main colour',
    extra: 'Additional colours',
    extraHint: 'Up to three.',
    families: 'Colour families',
    print: 'Print',
    plain: 'Plain',
    check: 'Robes wasn’t sure of this colour. Check it.',
  },
  // A piece's length (plan 2026-12-08-piece-length): her family's choices, by @robes/core id.
  length: {
    title: 'Length',
    clear: 'Not set',
    choices: {
      cropped: 'Cropped',
      waist: 'Waist',
      hip: 'Hip',
      longline: 'Longline',
      thigh: 'Thigh',
      knee: 'Knee',
      midi: 'Midi',
      ankle: 'Ankle',
      floor: 'Floor',
      mini: 'Mini',
      full: 'Full length',
      short: 'Short',
      capri: 'Capri',
    },
    // A length an older name guessed from a hanger photo, asked about on the piece's Length row
    // until she sets one (Annie, 10 Dec 2026): "Is this midi?", with the rose Check mark.
    ask: (length: string): string => `Is this ${length}?`,
    asked: {
      cropped: 'cropped',
      waist: 'waist length',
      hip: 'hip length',
      longline: 'longline',
      thigh: 'thigh length',
      knee: 'knee length',
      midi: 'midi',
      ankle: 'ankle length',
      floor: 'floor length',
      mini: 'mini',
      full: 'full length',
      short: 'short',
      capri: 'capri',
    },
    check: 'Robes guessed this length from the photo. Check it.',
    // Offered when the name says another length; never applied without her tap.
    renameOffer: (name: string): string => `Rename it ${name}?`,
    rename: 'Rename',
    renamed: 'Renamed.',
  },
  // The material model on a piece (legacy 2026-10-24): one material, the one it is mostly made of.
  // The family and material names live with the list in @robes/core/material.
  material: {
    title: 'Material',
    families: 'Material families',
    notSure: 'Not sure',
    check: 'Robes wasn’t sure of this material. Check it.',
  },
  // The piece record's rows and their one-field drawers (redline audit "Add a piece", 26 Oct).
  fields: {
    // What an empty row offers, in the faint ink, instead of a column of "Add".
    // A filled Notes row: the note prints beneath, the row is the door to change it.
    edit: 'Edit',
    name: { placeholder: 'What is it?' },
    brand: { placeholder: 'Who made it' },
    notes: { placeholder: 'How it fits, how you wear it' },
    detail: { placeholder: 'Strong padded shoulder', invalid: 'Letters and numbers only.' },
    // The category drill's back chevron.
    back: (to: string): string => `Back to ${to}`,
    price: {
      helper: 'Both optional. Robes fills them in when a receipt or a link carries them.',
      currencies: 'Currency',
      chip: (symbol: string, code: string): string => `${symbol} ${code}`,
    },
    size: {
      down: 'A size smaller',
      up: 'A size larger',
      conversion: (eu: number, us: number): string => `EU ${eu} · US ${us}`,
      notSure: 'Not sure',
    },
  },
  // The reveal after one photo (beta's step 3): her photo, then what Robes filed.

  wishlist: {
    // A wish's one button (Shop tab design, 2 Dec): it is hers now.
    toWardrobe: 'Save to wardrobe',
    toWardrobeToast: 'Saved to your wardrobe',
    // A wish's main action when it has no shop link (PRD, 2 Dec).
    find: 'Find this piece',
    removed: 'Removed from your wishlist.',
    remove: (label: string): string => `Remove ${label}`,
    // The filled heart on a wish's photograph (PRD rev 3 §7.2) lets it go.
    unwish: (label: string): string => `Remove ${label} from your wishlist`,
  },
  // The Shop (look prompt PRD H; Shop tab design, 2 Dec): the prompt she describes a piece in,
  // then pieces to buy.
  shop: {
    placeholder: 'Describe what you’re after…',
    label: 'Describe what to shop for',
    // The same box on a swap, in the picker.
    swapPlaceholder: 'Describe what to swap it for…',
    swapLabel: 'Describe what to swap it for',
    send: 'Send',
    // The send while a search is out, and the × that empties the box and the results.
    searching: 'Searching',
    clear: 'Clear search',
    // The resting tab: four ways in, each a search at a tap.
    startWith: 'Start with',
    starters: ['A raincoat', 'A little black dress', 'Blue denim jeans', 'Everyday trainers'],
    results: 'Shop results',
    nothing: 'Nothing found. Try other words.',
    // That a purchase may pay Robes: said beside every link out to a shop (the Shop piece's page,
    // a wish's page, a piece Robes picked), never over the results, which no longer leave the app
    // (Annie, 2 Dec; back on 3 Dec after a day without it).
    note: 'Robes may earn when you buy.',
    view: (name: string): string => `View ${name}`,
    open: (name: string, retailer: string): string => `Open ${name} at ${retailer}`,
    wish: (name: string): string => `Save ${name} to your wishlist`,
    unwish: (name: string): string => `Remove ${name} from your wishlist`,
    wished: 'Saved to your wishlist',
    unwished: 'Removed from your wishlist',
    // The tick on a result in the picker.
    pick: (name: string): string => `Pick ${name}`,
    picked: (name: string): string => `Picked: ${name}`,
    // A Shop piece's page: "Dresses · Max Mara", and its one button.
    back: 'Back to results',
    eyebrow: (category: string, brand: string | null | undefined): string =>
      brand?.trim() ? `${category} · ${brand.trim()}` : category,
    shopAt: (retailer: string): string => `Shop at ${retailer}`,
    gone: 'This piece is no longer in the Shop.',
    // A heart the catalogue didn't answer, after the app tried again.
    unreachable: 'The Shop isn’t answering. Try again shortly.',
  },
  // The one header (legacy a268ef0/809b13e): track + circle, category tabs, the 32pt count row.
  header: {
    addPiece: 'Add a piece',
    savePiece: 'Save a piece',
    categories: 'Categories',
    all: 'All',
    count: (n: number): string => (n === 1 ? '1 piece' : `${n} pieces`),
    wishCount: (n: number): string => `${n} wishlisted`,
    filter: 'Filter',
    layout: 'Layout',
    grid: 'Grid',
    list: 'List',
  },
  // The piece card and row (legacy b4b051a; Front Door canvas 3b).
  card: {
    worn: (n: number): string => `Worn ${n}×`,
    neverWorn: 'Never worn',
    // A row's meta before the first wear (PRD rev 3 §7.2).
    new: 'New',
    notYours: (price: string | null): string =>
      price ? `${price} · Not yours yet` : 'Not yours yet',
    // The star (Shop, Wardrobe & Wishlist PRD, 2 Dec): a favourite. Her favourites are the Hero Rack.
    star: (label: string): string => `Add ${label} to favourites`,
    unstar: (label: string): string => `Remove ${label} from favourites`,
    // In a picker the star only says a piece is a favourite (sheet taps brief, 9 Dec).
    favourite: (label: string): string => `${label} is a favourite`,
    starred: 'Added to favourites',
    unstarred: 'Removed from favourites',
    heroFull: 'The Hero Rack holds ten. Remove one first.',
    swipeRemove: 'Remove',
    swipeDelete: 'Delete',
    // A tile held in the grid peeks at the piece with the system menu.
    menu: { delete: 'Delete piece' },
    noPhoto: 'Photograph it',
  },
  filter: {
    title: 'Filter',
    season: 'Season',
    colour: 'Colour',
    seasons: SEASON_LABELS,
    wearFor: 'Tags',
    brand: 'Brand',
    allBrands: 'All brands',
    show: (n: number): string => (n === 1 ? 'Show 1 piece' : `Show ${n} pieces`),
    clear: 'Clear all',
    // The brand select, open: the list to pick from.
    brands: 'Brands',
    nothing: 'Nothing in your wardrobe here.',
    wishNothing: 'Nothing on your wishlist here.',
    showEverything: 'Show everything',
  },
  edit: 'Edit',
  addFailed: 'Robes couldn’t add those photos. Try again in a moment.',
  deleteFailed: 'Robes couldn’t remove that piece. Try again in a moment.',
  cameraDenied: 'Allow Robes to use the camera in Settings to photograph pieces.',
  category: 'Category',
  // Wardrobe › Inbox: one forwarded receipt at a time, every piece ticked until she unticks what
  // went back (Add Piece redline 05c). The notice is the card on Wardrobe while one waits (05b).
  inbox: {
    from: (retailer: string): string => `From ${retailer}`,
    today: 'Today',
    yesterday: 'Yesterday',
    read: (n: number): string => `${n} ${n === 1 ? 'piece' : 'pieces'} read`,
    untick: 'Untick anything that went back.',
    file: (n: number): string =>
      n === 0 ? 'File pieces' : `File ${n} ${n === 1 ? 'piece' : 'pieces'}`,
    toWishlist: 'Add to wishlist',
    skip: 'Skip',
    more: (n: number): string =>
      n === 1 ? 'One more receipt after this.' : `${countWord(n)} more receipts after this.`,
    filed: 'Filed.',
    skipped: 'Skipped.',
  },

  // Add a piece, end to end (design "Add Piece — Handoff", 2026-10-26): one sheet, every way in,
  // one Review before anything files. Where the pieces go is chosen once and carried through.
  // The Add pieces sheet (Front Door PRD rev 3 §4.6, §7.4): three tiles over the screen; Paste
  // URL turns it into Add from Link with the field inline. Over the draft it reads Add your pieces.
  // The search field under the glass (Robes MVP 3b).
  search: { pieces: 'Search your wardrobe', wishlist: 'Search your wishlist' },
  addSheet: {
    title: 'Add pieces',
    // Titled by where it files (Annie, P2 15 Nov).
    titleTo: { wardrobe: 'Add pieces to Wardrobe', wishlist: 'Add pieces to Wishlist' },
    draftTitle: 'Add your pieces',
    pasteUrl: 'Paste URL',
    photo: 'Photo',
    fromReceipt: 'From receipt',
    linkTitle: 'Add from Link',
    linkField: 'Paste a link',
    linkGo: 'Read the page',
    manual: 'Add without a photo',
  },
  // Receipts (PRD rev 3 §7.5): the Inbox as tabs, her forwarding address, the pieces by retailer.
  receipts: {
    title: 'Receipts',
    tabs: { inbox: 'Inbox', added: 'Added', discarded: 'Discarded' },
    forwardTo: 'Forward receipts to',
    extracted: 'Pieces will be extracted for your review.',
    group: (retailer: string, n: number): string => `${retailer} (${n})`,
    size: (size: string): string => `Size ${size}`,
    unknownRetailer: 'A receipt',
    add: (label: string): string => `Add ${label} to your wardrobe`,
    discard: (label: string): string => `Discard ${label}`,
    addAll: 'Add every piece',
    discardAll: 'Discard every piece',
    order: (ref: string): string => `Order ${ref}`,
    sender: (email: string): string => `From ${email}`,
    received: (day: string): string => `Received ${day}`,
    decided: (day: string): string => `Decided ${day}`,
    addedEmpty: 'Nothing added from a receipt yet.',
    discardedEmpty: 'Nothing discarded.',
    added: 'Added to your wardrobe.',
    discarded: 'Discarded.',
  },
  add: {
    title: 'Add pieces',
    close: 'Close',
    doors: {
      photograph: 'Take a photo',
      cameraRoll: 'Camera roll',
      link: 'Paste a link',
      receipt: 'Forward a receipt',
      manual: 'Add without a photo',
    },
    link: {
      eyebrow: 'Paste a link',
      title: 'Add from a',
      wink: 'shop page.',
      label: 'Link to the piece',
      placeholder: 'https://',
      paste: 'Paste',
      clear: 'Clear the link',
      // Where the piece goes, chosen on the Add pieces sheet; the link beside it files it to the
      // other place instead, in place (Annie, 16 Dec 2026).
      filingTo: {
        wardrobe: 'Filing to your wardrobe',
        wishlist: 'Filing to your wishlist',
      },
      switchTo: {
        wardrobe: 'Add to wishlist instead',
        wishlist: 'Add to wardrobe instead',
      },
      read: 'Read the page',
      reading: 'Reading the page…',
      failed: 'Robes couldn’t read that page.',
      fixIt: 'Fix it',
      // The shop refused us (a 403): the link is fine, so the card offers a screenshot instead
      // (link import handoff, 16 Dec 2026, board A). The shop is named by its web address.
      blocked: (address: string) => `${address} keeps its pages private.`,
      blockedLine: 'Screenshot the product page and we’ll fill in the piece’s details.',
      addScreenshot: 'Add a screenshot',
    },
    manual: {
      eyebrow: 'Without a photo',
      title: 'Add a',
      wink: 'piece.',
      addPhoto: 'Add a photo later',
      changePhoto: 'Change the photo',
      uploading: 'Adding the photo…',
      failed: 'Robes couldn’t add that piece. Try again in a moment.',
    },
    // What Review still says from before the list (Capture PRD 3c): a row while Robes reads,
    // and the photo that could not be read.
    review: {
      reading: 'Reading…',
      unread: 'Robes couldn’t read this one.',
      fillIn: 'Fill it in yourself',
      nothing: 'Robes couldn’t see a piece in those photos.',
      stalled: 'One photo didn’t upload. Take it again.',
      failed: 'Robes couldn’t file that. Try again in a moment.',
    },
    filed: {
      head: (n: number): string => `${countWord(n)} ${n === 1 ? 'piece' : 'pieces'}`,
      wink: 'filed.',
      line: {
        wardrobe: 'In your wardrobe, ready to style.',
        wishlist: (n: number): string =>
          n === 1 ? 'It’s on your wishlist.' : 'They’re on your wishlist.',
      },
      none: 'Nothing filed this time.',
      see: { wardrobe: 'See your wardrobe', wishlist: 'See your wishlist' },
      another: 'Add another',
    },
    file: (to: 'wardrobe' | 'wishlist'): string =>
      to === 'wishlist' ? 'Add to wishlist →' : 'Add to wardrobe →',
  },
  // Wardrobe › Photo (Capture PRD 3c, 10 Nov 2026; canvas frame 3c): several photographs in one
  // sitting, reviewed together, added at once. Every string is the PRD's.
  capture: {
    camera: {
      hint: ONE_PIECE_HINT,
      next: 'Next piece, or review when you’re done',
      ready: (n: number): string => (n === 1 ? '1 piece ready' : `${n} pieces ready`),
      review: (n: number): string => `Review ${n}`,
      // While her photos are still on their way: Review waits on the last of them, and said
      // nothing, so it read as stuck (testers, 2 Dec). Onboarding's camera says the same.
      uploaded: (n: number, total: number): string => `${n} of ${total} photos uploaded`,
      notUploaded: 'This photo couldn’t upload',
      close: 'Close',
      photos: 'Choose from your photos',
      // The strip's waiting tile, from the moment her photos are chosen until they arrive (the
      // phone prepares them all before handing any over).
      adding: 'Adding your photos…',
      shutter: 'Take photo',
      denied: 'Allow the camera in your settings to take a photo here.',
      // The sitting's limit (twelve photographs; each is read on its own).
      full: 'That’s twelve. Review these, then carry on.',
    },
    review: {
      title: 'Review',
      one: 'Review piece',
      of: (n: number, of: number): string => `Piece ${n} of ${of}`,
      head: (n: number): string => (n === 1 ? '1 piece' : `${n} pieces`),
      sub: 'Tap a piece to check its details. Remove anything that shouldn’t be here.',
      reading: 'Reading the details…',
      details: 'Add the details',
      another: '+ Add another piece',
      back: 'Back',
      open: (label: string): string => `Check ${label}`,
      remove: (label: string): string => `Remove ${label}`,
      removePiece: 'Remove this piece',
      done: 'Done',
      piece: 'Piece',
      colour: 'Colour',
      footnote: 'Seasons and what you wear it for live on the piece’s Wearing tab.',
      add: (n: number, to: 'wardrobe' | 'wishlist'): string => {
        const where = to === 'wishlist' ? 'wishlist' : 'wardrobe';
        return n === 1 ? `Add to ${where}` : `Add ${n} to ${where}`;
      },
      adding: 'Adding…',
    },
    added: (n: number, to: 'wardrobe' | 'wishlist'): string => {
      const where = to === 'wishlist' ? 'wishlist' : 'wardrobe';
      return n === 1 ? `1 piece added to your ${where}` : `${n} pieces added to your ${where}`;
    },
  },
  // The camera in the app (design "Add Piece — Handoff"): every shot is read as it is taken, and
  // Review opens on them, filing where the Add pieces sheet chose.
  camera: {
    title: 'Camera',
    close: 'Close the camera',
    shutter: 'Take the photo',
    taken: (n: number): string => (n === 1 ? '1 photo taken' : `${n} photos taken`),
    unreachable: 'Robes can’t reach the camera.',
    // The viewfinder before the camera answers, and the door when she refused it.
    waiting: 'The camera is opening.',
    allow: 'Allow the camera',
    // The alert where a refused camera was asked for from a button.
    settings: 'Open Settings',
    notNow: 'Not now',
    useDevice: 'Use the phone’s camera',
    leave: (n: number): string => (n === 1 ? 'Leave this photo?' : `Leave these ${n} photos?`),
    leaveBody: 'Nothing is filed until you review them.',
    leaveConfirm: 'Leave them',
    stay: 'Keep shooting',
  },
} as const;
