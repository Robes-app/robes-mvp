import { describe, expect, it } from 'vitest';
import {
  captureEyebrow,
  captureImage,
  capturePill,
  captureRows,
  captureStage,
  cropReads,
  cropsLanding,
  dismissSuggestion,
  dressingLine,
  type FoundPiece,
  filedCount,
  fileOnto,
  fileRow,
  filesOnly,
  foundKeys,
  isCaptureRow,
  refiles,
  removeRow,
  restoreRows,
  suggestedIds,
} from './capture';
import type { RackRow } from './index';

const READ = '11111111-1111-4111-8111-111111111111';
const HERS = '22222222-2222-4222-8222-222222222222';
const found = (index: number, over: Partial<FoundPiece> = {}): FoundPiece => ({
  index,
  label: ['Cropped sweatshirt', 'Leggings', 'Running trainers'][index] ?? 'Piece',
  category: ['Tops', 'Bottoms', 'Shoes'][index] ?? 'Other',
  categoryL2: null,
  color: null,
  colourShade: null,
  brand: null,
  material: null,
  cropAssetId: `33333333-3333-4333-8333-33333333333${index}`,
  match: null,
  ...over,
});
const keys = () => {
  let n = 0;
  return () => `p-0000000${n++}`;
};
const hers = (id = HERS): RackRow => ({
  key: id,
  pieceId: id,
  name: 'Lime green sweatshirt',
  category: 'Tops',
  brand: 'Adidas',
  role: null,
  proposal: null,
});

describe('captureRows', () => {
  it('makes one unfiled row per found piece, in the read’s order', () => {
    const rows = captureRows(READ, [found(2), found(0), found(1)], keys());
    expect(rows.map((r) => r.name)).toEqual(['Cropped sweatshirt', 'Leggings', 'Running trainers']);
    expect(rows.every(isCaptureRow)).toBe(true);
    expect(rows[0]?.proposal?.capture).toMatchObject({ readId: READ, index: 0 });
    expect(filedCount(rows)).toBe(0);
  });

  it('suggests her piece only on a close match', () => {
    const [close, far, none] = captureRows(
      READ,
      [
        found(0, { match: { pieceId: HERS, confidence: 0.8 } }),
        found(1, { match: { pieceId: HERS, confidence: 0.2 } }),
        found(2),
      ],
      keys(),
    );
    expect(close?.proposal?.capture?.suggestedPieceId).toBe(HERS);
    expect(far?.proposal?.capture?.suggestedPieceId).toBeNull();
    expect(none?.proposal?.capture?.suggestedPieceId).toBeNull();
  });

  it('reads category, colour and material in the small caps, skipping what was not seen', () => {
    const [full, bare] = captureRows(
      READ,
      [found(0, { colourShade: 'lime', material: 'cotton' }), found(1)],
      keys(),
    );
    expect(captureEyebrow(full as RackRow, 'Tops')).toBe('Tops · Lime · Cotton');
    expect(captureEyebrow(bare as RackRow, 'Bottoms')).toBe('Bottoms');
  });
});

describe('the rack', () => {
  const rows = captureRows(READ, [found(0), found(1), found(2)], keys());
  const [top, bottom, shoes] = rows as [RackRow, RackRow, RackRow];

  it('matching or adding turns a row filed, in place', () => {
    const next = fileRow(rows, top.key, hers());
    expect(next.map((r) => r.key)).toEqual([HERS, bottom.key, shoes.key]);
    expect(filedCount(next)).toBe(1);
  });

  // Filing keeps the picture current (Annie, 26 Nov): the filed row remembers the found row.
  it('a filed row remembers the found row it was, and filing alone is no change to the picture', () => {
    const next = fileRow(rows, top.key, hers());
    expect(next[0]?.filedFrom).toBe(top.key);
    expect(next[1]).toBe(bottom);
    expect(filesOnly(rows, next)).toBe(true);
    expect(filesOnly(next, fileRow(next, bottom.key, hers('x')))).toBe(true);
    // Nothing filed, a row taken off, or a filed row swapped for another piece: a change.
    expect(filesOnly(rows, rows)).toBe(false);
    expect(filesOnly(next, removeRow(next, [], bottom.key).rows)).toBe(false);
    expect(filesOnly(next, [hers('y'), bottom, shoes])).toBe(false);
  });

  // Liberty, 17 Dec: on a saved look a filing, or its Undo, is written at once.
  it('a filing and its Undo refile; anything else does not', () => {
    const next = fileRow(rows, top.key, hers());
    expect(refiles(rows, next)).toBe(true);
    expect(refiles(next, rows)).toBe(true);
    expect(refiles(rows, rows)).toBe(false);
    expect(refiles(rows, removeRow(rows, [], top.key).rows)).toBe(false);
    // Her piece swapped for another, or a found row for another found row: not a filing.
    expect(refiles(next, [hers('y'), bottom, shoes])).toBe(false);
    expect(refiles(rows, [{ ...bottom, key: 'other' }, bottom, shoes])).toBe(false);
    // Read back from the server, in its own order and without `filedFrom`: its Undo still refiles.
    const { filedFrom: _from, ...readBack } = next[0] as RackRow;
    expect(refiles([bottom, shoes, readBack], rows)).toBe(true);
    // A found row put back while another of her pieces is swapped is not.
    expect(refiles([readBack, hers('z')], [top, hers('y')])).toBe(false);
  });

  it('carries filings onto the saved rack, and nothing else she changed', () => {
    const next = fileRow(rows, top.key, hers());
    // On her phone shoes are off the look, waiting for Update look; saved, they are still on.
    const waiting = next.filter((r) => r.key !== shoes.key);
    const before = rows.filter((r) => r.key !== shoes.key);
    const written = fileOnto(rows, before, waiting);
    expect(written.map((r) => r.key).sort()).toEqual([HERS, bottom.key, shoes.key].sort());
    expect(written.find((r) => r.key === HERS)?.filedFrom).toBe(top.key);
    // The Undo puts the found row back in the filed row's place.
    const { filedFrom: _from, ...readBack } = next[0] as RackRow;
    const saved = [bottom, shoes, readBack];
    expect(
      fileOnto(saved, saved, rows)
        .map((r) => r.key)
        .sort(),
    ).toEqual(rows.map((r) => r.key).sort());
  });

  it('a filed row already on the rack is not filed from anything', () => {
    const once = fileRow(rows, top.key, hers());
    const twice = fileRow(once, bottom.key, hers());
    expect(twice.some((r) => r.filedFrom === bottom.key)).toBe(false);
  });

  it('never hangs her piece twice', () => {
    const once = fileRow(rows, top.key, hers());
    const twice = fileRow(once, bottom.key, hers());
    expect(twice.map((r) => r.key)).toEqual([HERS, shoes.key]);
  });

  it('a wish takes a found row as a piece to find, and is never hung twice', () => {
    const wish = (key: string): RackRow => ({
      key,
      pieceId: null,
      name: 'Black leather biker jacket',
      category: 'Outerwear',
      categoryL2: null,
      brand: 'Totême',
      role: null,
      proposal: {
        key,
        name: 'Black leather biker jacket',
        category: 'Outerwear',
        color: '',
        brand: 'Totême',
        retailerHint: '',
        pricePoint: '€1200',
        role: null,
        wishlisted: true,
        wishlistItemId: 'wish-1',
        capture: null,
      },
    });
    const once = fileRow(rows, top.key, wish(top.key));
    expect(once.map((r) => r.proposal?.wishlistItemId ?? null)).toEqual(['wish-1', null, null]);
    expect(once[0]?.filedFrom).toBe(top.key);
    expect(filesOnly(rows, once)).toBe(true);
    expect(isCaptureRow(once[0] as RackRow)).toBe(false);
    const twice = fileRow(once, bottom.key, wish(bottom.key));
    expect(twice.map((r) => r.key)).toEqual([top.key, shoes.key]);
  });

  it('removes a row and Undo restores every removed row where it stood', () => {
    const a = removeRow(rows, [], top.key);
    const b = removeRow(a.rows, a.removed, shoes.key);
    expect(b.rows.map((r) => r.key)).toEqual([bottom.key]);
    expect(b.removed).toHaveLength(2);
    expect(restoreRows(b.rows, b.removed).map((r) => r.key)).toEqual(rows.map((r) => r.key));
  });

  it('ignores a key that is not on the rack', () => {
    const out = removeRow(rows, [], 'p-nothere0');
    expect(out.rows).toHaveLength(3);
    expect(out.removed).toHaveLength(0);
  });
});

describe('captureStage', () => {
  const rest = { rows: 0, finding: false, failed: false, settled: false, cleared: false };
  it('asks first, and offers the same card as optional once she skips or saves', () => {
    expect(captureStage(rest)).toBe('ask');
    expect(captureStage({ ...rest, settled: true })).toBe('photo');
  });
  it('is finding while the read runs, then the rack', () => {
    expect(captureStage({ ...rest, finding: true })).toBe('finding');
    expect(captureStage({ ...rest, rows: 3 })).toBe('rack');
  });
  it('keeps the photo when the read fails or every row is removed', () => {
    expect(captureStage({ ...rest, failed: true })).toBe('failed');
    expect(captureStage({ ...rest, cleared: true })).toBe('clear');
  });
});

describe('found rows and their crops', () => {
  const [top, bottom] = captureRows(READ, [found(0), found(1)], keys());
  if (!top || !bottom) throw new Error('two rows');
  const crop = (status: 'pending' | 'ready' | 'failed', renditions: unknown[] = []) => ({
    assetId: top.proposal?.capture?.cropAssetId ?? '',
    status,
    renditions,
  });

  it('keeps a look landing while any found row’s crop is still being made', () => {
    expect(cropsLanding(undefined)).toBe(false);
    expect(cropsLanding({ captureImages: {} })).toBe(false);
    expect(cropsLanding({ captureImages: { a: crop('ready'), b: crop('pending') } })).toBe(true);
    expect(cropsLanding({ captureImages: { a: crop('ready'), b: crop('failed') } })).toBe(false);
  });

  it('fetches the read for found rows a saved look holds no crop for, once per read', () => {
    const saved = (captureImages: Record<string, unknown>) => ({ status: 'saved', captureImages });
    expect(cropReads([top, bottom], saved({}))).toEqual([READ]);
    expect(cropReads([top, bottom], saved({ [top.key]: crop('pending') }))).toEqual([READ]);
    expect(
      cropReads([top, bottom], saved({ [top.key]: crop('pending'), [bottom.key]: crop('ready') })),
    ).toEqual([]);
    expect(cropReads([hers()], saved({}))).toEqual([]);
  });

  it('leaves a draft to its look, which its rows are written to at once', () => {
    expect(cropReads([top, bottom], { status: 'draft', captureImages: {} })).toEqual([]);
  });

  it('draws whichever crop has landed, the look’s first', () => {
    const ready = crop('ready', [{ width: 200 }]);
    expect(captureImage(top, ready, crop('ready'))).toBe(ready);
    expect(captureImage(top, crop('pending'), ready)).toBe(ready);
    const pending = crop('pending');
    expect(captureImage(top, pending, undefined)).toBe(pending);
    expect(captureImage(top, undefined, pending)).toBe(pending);
  });

  it('stands in a pending crop before anything has come back, and none for a failed one', () => {
    expect(captureImage(top, undefined, undefined)).toEqual({
      assetId: top.proposal?.capture?.cropAssetId,
      status: 'pending',
      width: null,
      height: null,
      blurhash: null,
      renditions: [],
    });
    expect(captureImage(top, undefined, crop('failed'))).toBeNull();
    expect(captureImage(hers(), undefined, undefined)).toBeNull();
  });
});

describe('capturePill', () => {
  const base = { rows: 3, drawn: false, drawing: false, stale: false };
  it('shows nothing before pieces are found', () => {
    expect(capturePill({ ...base, rows: 0 })).toBeNull();
  });
  it('asks to dress her model before the first picture', () => {
    expect(capturePill(base)).toBe('dress');
  });
  it('shows nothing while a picture is drawn', () => {
    expect(capturePill({ ...base, drawing: true })).toBeNull();
    expect(capturePill({ ...base, drawn: true, stale: true, drawing: true })).toBeNull();
  });
  it('offers Update model only once the picture is behind', () => {
    expect(capturePill({ ...base, drawn: true })).toBeNull();
    expect(capturePill({ ...base, drawn: true, stale: true })).toBe('update');
  });
  // Liberty, 17 Dec: the onboarding's saved looks had no Dress your model.
  it('a saved look asks to dress her model until it is drawn, never Update model', () => {
    const saved = { ...base, saved: true };
    expect(capturePill(saved)).toBe('dress');
    expect(capturePill({ ...saved, rows: 0 })).toBeNull();
    expect(capturePill({ ...saved, drawing: true })).toBeNull();
    expect(capturePill({ ...saved, drawn: true, stale: true })).toBeNull();
    // A change of hers waits: Update look at the foot draws, so the pill gives way.
    expect(capturePill({ ...saved, waiting: true })).toBeNull();
  });
});

describe('dressingLine', () => {
  it('names each piece by its last word', () => {
    expect(
      dressingLine([
        { name: 'Cream fringe knit' },
        { name: 'Black midi skirt' },
        { name: 'Boots' },
      ]),
    ).toBe('Knit · skirt · boots');
  });
  it('is empty with no pieces', () => {
    expect(dressingLine([])).toBe('');
  });
});

describe('foundKeys', () => {
  it('keys each piece found so far, two of one name apart', () => {
    const keys = foundKeys([
      { label: 'Gold hoop', category: 'Accessories' },
      { label: 'Black boot', category: 'Shoes' },
      { label: 'Gold hoop', category: 'Accessories' },
    ]).map((k) => k.key);
    expect(keys).toEqual([
      'Accessories:Gold hoop:0',
      'Shoes:Black boot:0',
      'Accessories:Gold hoop:1',
    ]);
  });
});

describe('her next likeliest pieces (Looks like your…, Annie 27 Nov)', () => {
  const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const close = { pieceId: A, confidence: 0.9 };

  it('carries the read’s other matches behind the likeliest, once each, and none without a match', () => {
    const [row] = captureRows(
      READ,
      [found(0, { match: close, alsoMatches: [B, A, B, C] })],
      keys(),
    );
    expect(row?.proposal?.capture?.alsoSuggestedIds).toEqual([B, C]);
    expect(suggestedIds(row as RackRow)).toEqual([A, B, C]);
    const [none] = captureRows(
      READ,
      [found(0, { match: { pieceId: A, confidence: 0.2 }, alsoMatches: [B] })],
      keys(),
    );
    expect(suggestedIds(none as RackRow)).toEqual([]);
  });

  it('× moves to the next likeliest, then to none', () => {
    const rows = captureRows(READ, [found(0, { match: close, alsoMatches: [B] })], keys());
    const key = rows[0]?.key as string;
    const once = dismissSuggestion(rows, key);
    expect(suggestedIds(once[0] as RackRow)).toEqual([B]);
    const twice = dismissSuggestion(once, key);
    expect(suggestedIds(twice[0] as RackRow)).toEqual([]);
  });

  it('× on a piece shown past the likeliest drops it and every one before it', () => {
    const rows = captureRows(READ, [found(0, { match: close, alsoMatches: [B, C] })], keys());
    const key = rows[0]?.key as string;
    expect(suggestedIds(dismissSuggestion(rows, key, B)[0] as RackRow)).toEqual([C]);
  });
});
