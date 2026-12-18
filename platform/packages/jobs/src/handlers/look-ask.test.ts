import { AiError, type AiErrorCode, createFakeProvider } from '@robes/ai';
import { FEATURE, fakeOutput } from '@robes/ai/prompts/look-ask';
import { verifiedUserId } from '@robes/db';
import { describe, expect, it, vi } from 'vitest';
import { createLookAskHandler, noteWithoutLength } from './look-ask';

const USER = verifiedUserId('11111111-1111-4111-8111-111111111111');
const LOOK = '77777777-7777-4777-8777-777777777777';
const TROUSER = '22222222-2222-4222-8222-222222222222';
const JEAN = '33333333-3333-4333-8333-333333333333';
const NOT_HERS = '44444444-4444-4444-8444-444444444444';
const CAMI = '55555555-5555-4555-8555-555555555555';

function setup(
  anchorPieceId: string | null = null,
  proposals: unknown[] = [],
  shop?: (...args: unknown[]) => Promise<unknown[]>,
  answerWith?: (fake: ReturnType<typeof fakeOutput>) => unknown,
  moreCloset: object[] = [],
) {
  const ai = createFakeProvider({
    [FEATURE]: (req) => {
      const fake = fakeOutput(req.system, req.user);
      return answerWith ? answerWith(fake) : fake;
    },
  });
  const pieces = { setLength: vi.fn(async () => true), rename: vi.fn(async () => true) };
  const generateJson = vi.spyOn(ai, 'generateJson');
  const lookPrompt = { notice: vi.fn(async () => true), remember: vi.fn(async () => {}) };
  const ledger = { record: vi.fn(async () => {}) };
  const closet = [
    {
      id: TROUSER,
      label: 'White wide-leg trouser',
      category: 'Bottoms',
      color: 'white',
      brand: null,
      timesWorn: 0,
    },
    {
      id: JEAN,
      label: 'Dark straight jean',
      category: 'Bottoms',
      categoryL2: 'Jeans',
      color: 'indigo',
      brand: 'Agolde',
      timesWorn: 3,
    },
    ...moreCloset,
  ];
  const handler = createLookAskHandler({
    ai,
    styling: {
      context: vi.fn(async () => ({
        gender: 'woman',
        styleDna: { brands: ['COS'] },
        shop: { currency: 'EUR', timezone: 'Europe/Dublin', investmentLevel: 'under_500' },
        styleIcons: [],
        closet,
        wishes: [
          {
            id: CAMI,
            label: 'Silk cami',
            category: 'Tops',
            color: 'coral',
            brand: 'Vince',
            sourceLabel: 'vince.com',
            price: 89,
            currency: 'EUR',
          },
        ],
        firstName: null,
        wardrobeCount: 2,
      })),
    } as never,
    suggested: {
      look: vi.fn(async (_u: string, id: string) =>
        id === LOOK
          ? { look: { name: 'Harbour dinner', anchorPieceId, proposals }, pieces: [], siblings: [] }
          : undefined,
      ),
    } as never,
    lookPrompt,
    ledger,
    pieces,
    ...(shop ? { shop: shop as never } : {}),
  });
  const writeStage = vi.fn(async () => {});
  const run = (text: string, extra: Record<string, unknown> = {}) =>
    handler.run({
      jobId: '66666666-6666-4666-8666-666666666666',
      userId: USER,
      input: {
        lookId: LOOK,
        surface: 'draft',
        text,
        rack: [
          { key: TROUSER, pieceId: TROUSER, proposal: null, styled: 'cuffed once' },
          { key: NOT_HERS, pieceId: NOT_HERS, proposal: null },
          {
            key: 'p-aaaa1111',
            pieceId: null,
            proposal: { name: 'Black mules', category: 'Shoes', brand: 'Toteme' },
            was: 'Tan loafers',
          },
        ],
        ...extra,
      },
      signal: new AbortController().signal,
      writeStage,
      isCancelled: async () => false,
    });
  const answer = () =>
    (writeStage.mock.calls.at(-1) as unknown as [string, { ask: unknown }])[1].ask;
  return { run, answer, generateJson, lookPrompt, ledger, pieces };
}

describe('look_ask: a length she gives her own piece is kept on it (look-ask v8)', () => {
  it('offers her pieces’ own length choices, and none for a proposal', async () => {
    const { run, generateJson } = setup();
    await run('the jeans are longer');
    const system = generateJson.mock.calls[0]?.[0].system ?? '';
    expect(system).toContain('HOW LONG HER PIECES ARE');
    expect(system).toContain('[0] cropped, ankle, full');
    expect(system).not.toMatch(/^\[2\] /m);
  });

  it('keeps a length of hers on the piece, and nothing for a proposal or a choice not its own', async () => {
    const { run, pieces } = setup(null, [], undefined, (fake) => ({
      ...fake,
      intent: 'styled',
      styled: [{ i: 0, note: 'full length, to the shoe' }],
      lengths: [
        { i: 0, length: 'full' },
        { i: 0, length: 'cropped' },
        { i: 2, length: 'ankle' },
        { i: 0, length: 'midi' },
      ],
    }));
    await expect(run('they are full length')).resolves.toBeDefined();
    expect(pieces.setLength).toHaveBeenCalledTimes(1);
    expect(pieces.setLength).toHaveBeenCalledWith(USER, TROUSER, 'full');
  });

  // Annie, 9 Dec: "cropped" printed under the jeans' name broke the piece card.
  it('writes no styled note that was only the length, and keeps one on how it is worn', async () => {
    const lengthOnly = setup(null, [], undefined, (fake) => ({
      ...fake,
      intent: 'styled',
      styled: [{ i: 0, note: 'cropped' }],
      lengths: [{ i: 0, length: 'cropped' }],
    }));
    await lengthOnly.run('they are cropped');
    expect((lengthOnly.answer() as { styled: unknown[] }).styled).toEqual([]);
    const worn = setup(null, [], undefined, (fake) => ({
      ...fake,
      intent: 'styled',
      styled: [{ i: 0, note: 'untucked, cropped' }],
      lengths: [{ i: 0, length: 'cropped' }],
    }));
    await worn.run('untuck them, and they are cropped');
    expect((worn.answer() as { styled: { note: string }[] }).styled).toEqual([
      { key: TROUSER, note: 'untucked, cropped' },
    ]);
  });

  // Annie, 18 Dec 2026: "the jumper is shorter and a darker green", twice. The length was kept on
  // the jumper, the answer carried nothing for it, and the app said it couldn't make the change.
  it('tells the client the lengths it kept, and keeps what else the note said', async () => {
    const { run, answer } = setup(null, [], undefined, (fake) => ({
      ...fake,
      intent: 'styled',
      styled: [{ i: 0, note: 'shorter, darker green' }],
      lengths: [
        { i: 0, length: 'cropped' },
        { i: 2, length: 'ankle' },
      ],
    }));
    await run('they are shorter and a darker green');
    expect(answer()).toMatchObject({
      styled: [{ key: TROUSER, note: 'darker green' }],
      lengths: [{ key: TROUSER, length: 'cropped' }],
    });
  });

  it('reports no length it could not keep', async () => {
    const { run, answer, pieces } = setup(null, [], undefined, (fake) => ({
      ...fake,
      intent: 'styled',
      styled: [],
      lengths: [{ i: 0, length: 'cropped' }],
    }));
    pieces.setLength.mockResolvedValueOnce(false);
    await run('they are cropped');
    expect((answer() as { lengths: unknown[] }).lengths).toEqual([]);
  });

  it('renames her piece only when its name says another length', async () => {
    const plain = setup(null, [], undefined, (fake) => ({
      ...fake,
      intent: 'styled',
      styled: [],
      lengths: [{ i: 0, length: 'cropped' }],
    }));
    await plain.run('they are cropped');
    expect(plain.pieces.rename).not.toHaveBeenCalled();
  });
});

describe('look_ask: a name that says another length says hers (Annie, 9 Dec)', () => {
  it('"Full length jeans" said cropped becomes "Cropped jeans", on the piece and the row', async () => {
    const FULL = '99999999-0000-4000-8000-000000000001';
    const full = {
      id: FULL,
      label: 'Full length jeans',
      category: 'Bottoms',
      categoryL2: 'Jeans',
      color: 'black',
      brand: null,
      timesWorn: 0,
    };
    const { run, pieces, answer } = setup(
      null,
      [],
      undefined,
      (fake) => ({
        ...fake,
        intent: 'styled',
        styled: [],
        lengths: [{ i: 0, length: 'cropped' }],
      }),
      [full],
    );
    await run('they are cropped', { rack: [{ key: FULL, pieceId: FULL, proposal: null }] });
    expect(pieces.setLength).toHaveBeenCalledWith(USER, FULL, 'cropped');
    expect(pieces.rename).toHaveBeenCalledWith(USER, FULL, 'Cropped jeans');
    expect(JSON.stringify(answer())).not.toContain('Full length jeans');
  });
});

describe('look_ask handler (the look prompt)', () => {
  it('names her rack from her wardrobe and resolves a swap to her piece by key', async () => {
    const { run, answer, generateJson, ledger } = setup();
    await expect(run('swap the trouser for the dark straight jean')).resolves.toEqual({
      status: 'succeeded',
    });
    const system = generateJson.mock.calls[0]?.[0].system ?? '';
    expect(system).toContain('[0] White wide-leg trouser [Bottoms] (hers) — worn: cuffed once');
    expect(system).toContain(
      '[1] Black mules [Shoes] (a piece Robes proposed, not hers yet) — just changed; was: Tan loafers',
    );
    expect(system).not.toContain(NOT_HERS);
    // The pool is her wardrobe minus what is on the look.
    expect(system).toContain('[0] Dark straight jean [Bottoms], indigo, Agolde');
    expect(answer()).toMatchObject({
      intent: 'swap',
      // The swap names the piece's subcategory, so the rack's eyebrow reads the sheet.
      swaps: [
        {
          key: TROUSER,
          to: { pieceId: JEAN, name: 'Dark straight jean', categoryL2: 'Jeans', brand: 'Agolde' },
        },
      ],
      noticed: false,
    });
    expect(ledger.record).toHaveBeenCalledWith(
      expect.objectContaining({ feature: 'looks.ask', status: 'ok' }),
    );
  });

  it('holds the look’s anchor whatever the request says, so a swap never takes it', async () => {
    const { run, answer, generateJson } = setup(TROUSER);
    await run('swap the trouser for the dark straight jean');
    const system = generateJson.mock.calls[0]?.[0].system ?? '';
    expect(system).toContain(
      '[0] White wide-leg trouser [Bottoms] — KEEP (anchored, never changes)',
    );
    expect(answer()).toMatchObject({ swaps: [] });
  });

  it('holds the wish a draft was started from, whatever the request says', async () => {
    const { run, generateJson } = setup(null, [
      { key: 'p-aaaa1111', name: 'Black mules', anchor: true },
    ]);
    await run('lose the mules');
    expect(generateJson.mock.calls[0]?.[0].system ?? '').toContain(
      'Black mules [Shoes] — KEEP (anchored, never changes)',
    );
  });

  it('a rule waits as a Robes-noticed line, never changing the look', async () => {
    const { run, answer, lookPrompt } = setup();
    await run("I don't wear double denim");
    expect(answer()).toMatchObject({
      intent: 'rule',
      rule: 'No double denim',
      swaps: [],
      noticed: true,
    });
    expect(lookPrompt.notice).toHaveBeenCalledWith(USER, {
      list: 'rules',
      text: 'No double denim',
      because: 'You said it on “Harbour dinner”',
      origin: 'prompt',
    });
    // Every line lands in her memory as an ask about this look.
    expect(lookPrompt.remember).toHaveBeenCalledWith(USER, {
      kind: 'ask',
      surface: 'draft',
      subject: 'Harbour dinner',
      body: "I don't wear double denim",
      lookId: LOOK,
    });
  });

  it('a note about the whole picture comes back as a picture note, the look unchanged', async () => {
    const { run, answer, lookPrompt } = setup();
    await run('a different pose, walking');
    expect(answer()).toMatchObject({
      intent: 'picture',
      picture: 'a different pose, walking',
      reply: '',
      swaps: [],
      adds: [],
      styled: [],
      noticed: false,
    });
    expect(lookPrompt.notice).not.toHaveBeenCalled();
  });

  it('puts every changed row back when none is named, and drafts a vague ask', async () => {
    const { run, answer } = setup();
    await run('put it back');
    expect(answer()).toMatchObject({ intent: 'back', back: [], backAll: true });
    await run('too dressy');
    expect(answer()).toMatchObject({ intent: 'draft', swaps: [] });
    expect((answer() as { draft: string }).draft).toMatch(/^Change the white wide-leg trouser/);
  });

  it('Shop off keeps the answer to her wardrobe; Shop on reaches for her wishlist', async () => {
    const { run, answer, generateJson } = setup();
    // Off: no wishlist in the pool, and a new piece Robes would invent is dropped.
    await run('swap the trouser for a red skirt', { balance: 'owned' });
    const off = generateJson.mock.calls[0]?.[0].system ?? '';
    expect(off).toContain('Shop is OFF');
    expect(off).not.toContain('Silk cami');
    expect(answer()).toMatchObject({ intent: 'swap', swaps: [] });
    // On: her wishes follow her wardrobe in the pool, marked; a swap to one is that wish.
    await run('swap the trouser for the silk cami', { balance: 'mix' });
    const on = generateJson.mock.calls[1]?.[0].system ?? '';
    expect(on).toContain('[1] Silk cami [Tops], coral, Vince (on her wishlist, not hers yet)');
    expect(answer()).toMatchObject({
      intent: 'swap',
      swaps: [
        {
          key: TROUSER,
          to: {
            proposal: {
              name: 'Silk cami',
              category: 'Tops',
              brand: 'Vince',
              retailerHint: 'vince.com',
              pricePoint: '€89',
              wishlisted: true,
              wishlistItemId: CAMI,
            },
          },
        },
      ],
    });
    // Shop alone (`new`): her wishes are offered, nothing she owns is.
    await run('swap the trouser for the silk cami', { balance: 'new' });
    const alone = generateJson.mock.calls[2]?.[0].system ?? '';
    expect(alone).toContain('Silk cami [Tops], coral, Vince (on her wishlist, not hers yet)');
    expect(alone).not.toContain('Dark straight jean');
    // Unset (an older client): the wardrobe-first pool, as before.
    await run('swap the trouser for a red skirt');
    expect(generateJson.mock.calls[3]?.[0].system).not.toContain('Silk cami');
    expect(answer()).toMatchObject({ swaps: [{ key: TROUSER, to: { proposal: {} } }] });
  });

  // "Add high heels" on a look with no heels (testing, 14 Nov): the piece lands as a new row —
  // one she owns by its id, a wish with its identity, a new one with brand, retailer and price.
  it('adds a piece as a new row, or in place of the row already wearing its slot', async () => {
    const { run, answer, generateJson } = setup();
    const blank = { name: '', brand: '', retailer_hint: '', price_point: '', category: '' };
    generateJson.mockResolvedValueOnce({
      data: {
        intent: 'swap',
        reply: '',
        swaps: [],
        back: [],
        styled: [],
        draft: '',
        rule: '',
        follow_up: 'Do the heels work?',
        adds: [
          { pool_index: 0, ...blank },
          { pool_index: 1, ...blank },
          {
            pool_index: -1,
            name: 'Black slingback heels',
            brand: 'Aeyde',
            retailer_hint: 'aeyde.com',
            price_point: '€295',
            category: 'Shoes',
          },
        ],
      },
      usage: {},
    } as never);
    await run('add high heels', { balance: 'mix' });
    const system = generateJson.mock.calls[0]?.[0].system ?? '';
    expect(system).toContain('put it in "adds"');
    // The look already wears a bottom and shoes: the jean and the heels take their rows (one of
    // each, tester 1 Dec); the cami is a new row.
    expect(answer()).toMatchObject({
      intent: 'swap',
      swaps: [
        {
          key: TROUSER,
          to: {
            pieceId: JEAN,
            name: 'Dark straight jean',
            category: 'Bottoms',
            categoryL2: 'Jeans',
          },
        },
        {
          key: 'p-aaaa1111',
          to: {
            proposal: {
              name: 'Black slingback heels',
              brand: 'Aeyde',
              retailerHint: 'aeyde.com',
              pricePoint: '€295',
            },
          },
        },
      ],
      followUp: 'Do the heels work?',
      adds: [
        {
          proposal: {
            name: 'Silk cami',
            wishlisted: true,
            wishlistItemId: CAMI,
            pricePoint: '€89',
          },
        },
      ],
    });
  });

  it('with Shop on, a new piece Robes proposes becomes a real one from the catalogue', async () => {
    const heels = {
      name: 'Slingback pumps',
      brand: 'Mango',
      retailerHint: 'mango.com',
      pricePoint: '€60',
      url: 'https://buy.trychannel3.com/heels',
    };
    const shop = vi.fn(async (_her: unknown, wanted: unknown) =>
      (wanted as unknown[]).map(() => heels),
    );
    const blank = { name: '', brand: '', retailer_hint: '', price_point: '', category: '' };
    const said = {
      data: {
        intent: 'swap',
        reply: '',
        swaps: [],
        back: [],
        styled: [],
        draft: '',
        rule: '',
        adds: [
          { pool_index: 0, ...blank },
          {
            pool_index: -1,
            name: 'Black slingback heels',
            brand: 'Aeyde',
            retailer_hint: 'aeyde.com',
            price_point: '€295',
            category: 'Shoes',
          },
        ],
      },
      usage: {},
    } as never;
    const on = setup(null, [], shop);
    on.generateJson.mockResolvedValueOnce(said);
    await on.run('add high heels', { balance: 'mix' });
    // Only the new piece is looked for, with what her profile says of her.
    expect(shop).toHaveBeenCalledWith(
      {
        currency: 'EUR',
        timezone: 'Europe/Dublin',
        investmentLevel: 'under_500',
        gender: 'woman',
        brands: ['COS'],
      },
      [expect.objectContaining({ name: 'Black slingback heels', category: 'Shoes' })],
    );
    expect(on.answer()).toMatchObject({
      swaps: [
        { key: TROUSER, to: { pieceId: JEAN } },
        { key: 'p-aaaa1111', to: { proposal: { ...heels, category: 'Shoes' } } },
      ],
      adds: [],
    });

    // Shop off: nothing is asked of the catalogue.
    shop.mockClear();
    const off = setup(null, [], shop);
    off.generateJson.mockResolvedValueOnce(said);
    await off.run('add high heels', { balance: 'owned' });
    expect(shop).not.toHaveBeenCalled();
  });

  it('never puts the same piece on twice: two identical proposed bags land as one row', async () => {
    const shop = vi.fn(async (_her: unknown, wanted: unknown) =>
      (wanted as unknown[]).map(() => ({
        name: 'Puzzle bag',
        brand: 'Loewe',
        retailerHint: 'loewe.com',
        pricePoint: '€450',
        url: 'https://buy.trychannel3.com/puzzle',
      })),
    );
    const { run, answer, generateJson } = setup(null, [], shop);
    const bag = {
      pool_index: -1,
      name: 'Loewe Puzzle bag',
      brand: 'Loewe',
      retailer_hint: 'loewe.com',
      price_point: '€450',
    };
    generateJson.mockResolvedValueOnce({
      data: {
        intent: 'swap',
        reply: '',
        swaps: [],
        back: [],
        styled: [],
        draft: '',
        rule: '',
        // The same bag twice, once filed loosely; the finder answers both with one product.
        adds: [
          { ...bag, category: 'Bags' },
          { ...bag, name: 'Small Puzzle bag', category: 'Accessories' },
        ],
      },
      usage: {},
    } as never);
    await run('add a bag', { balance: 'mix' });
    const result = answer() as { swaps: unknown[]; adds: { proposal: { url: string } }[] };
    expect(result.swaps).toEqual([]);
    expect(result.adds).toHaveLength(1);
    expect(result.adds[0]?.proposal.url).toBe('https://buy.trychannel3.com/puzzle');
  });

  it('drops an add that repeats a row, and never swaps out a held row for a slot', async () => {
    const { run, answer, generateJson } = setup();
    generateJson.mockResolvedValueOnce({
      data: {
        intent: 'swap',
        reply: '',
        swaps: [],
        back: [],
        styled: [],
        draft: '',
        rule: '',
        adds: [
          {
            pool_index: -1,
            name: 'Black mules',
            brand: 'Toteme',
            retailer_hint: '',
            price_point: '',
            category: 'Shoes',
          },
          {
            pool_index: -1,
            name: 'Linen shorts',
            brand: 'COS',
            retailer_hint: '',
            price_point: '',
            category: 'Bottoms',
          },
        ],
      },
      usage: {},
    } as never);
    await run('add shoes and shorts', {
      balance: 'mix',
      rack: [
        { key: TROUSER, pieceId: TROUSER, proposal: null, keep: true },
        {
          key: 'p-aaaa1111',
          pieceId: null,
          proposal: { name: 'Black mules', category: 'Shoes', brand: 'Toteme' },
        },
      ],
    });
    expect(answer()).toMatchObject({ swaps: [], adds: [] });
  });

  it('refuses a look that isn’t hers and bad input', async () => {
    const { run } = setup();
    await expect(run('hi', { lookId: TROUSER })).rejects.toMatchObject({ code: 'not_found' });
    await expect(run('')).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('a tapped reason is a clear instruction: the look changes, a question follows, memory keeps it', async () => {
    const { run, answer, generateJson, lookPrompt } = setup();
    // No words: the reasons alone are the ask (look prompt PRD F10, F11).
    await run('', { reasons: ['dressy', 'colours'] });
    const system = generateJson.mock.calls[0]?.[0].system ?? '';
    expect(system).toContain(
      'SHE TAPPED WHAT IS NOT RIGHT WITH THIS LOOK: it is too dressy; the colours are not right.',
    );
    expect(generateJson.mock.calls[0]?.[0].user).toContain('She typed nothing');
    const result = answer() as { intent: string; swaps: unknown[]; followUp?: string };
    expect(result.intent).toBe('swap');
    expect(result.swaps).toHaveLength(1);
    expect(result.followUp).toBe('How does the change look?');
    expect(lookPrompt.remember).toHaveBeenCalledWith(
      USER,
      expect.objectContaining({ body: 'it is too dressy · the colours are not right' }),
    );
    // With her words, both ride into memory, the reasons first.
    await run('nothing black', { reasons: ['colours'] });
    expect(lookPrompt.remember).toHaveBeenLastCalledWith(
      USER,
      expect.objectContaining({ body: 'the colours are not right · nothing black' }),
    );
  });

  it('refuses an ask that says nothing: no words and no reason', async () => {
    const { run } = setup();
    await expect(run('')).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(run('', { reasons: [] })).rejects.toMatchObject({ code: 'invalid_input' });
  });

  // A cut-off answer, as production's of 28 Nov: 3,846 in, 2,384 out, the JSON unfinished.
  const cutOff = (code: AiErrorCode = 'invalid_output') =>
    new AiError(code, {
      model: 'gemini-3.1-flash-lite',
      family: 'gemini-flash-lite',
      tokensIn: 3846,
      tokensOut: 2384,
      images: 0,
      costMicros: 4538,
      latencyMs: 9000,
    });

  it('asks once more when the answer is cut off mid-JSON, and both calls are in the ledger', async () => {
    const { run, answer, generateJson, ledger, lookPrompt } = setup();
    generateJson.mockRejectedValueOnce(cutOff());
    await expect(run('swap the trouser for the dark straight jean')).resolves.toEqual({
      status: 'succeeded',
    });
    expect(generateJson).toHaveBeenCalledTimes(2);
    // The same question both times.
    expect(generateJson.mock.calls[1]?.[0].system).toBe(generateJson.mock.calls[0]?.[0].system);
    expect(answer()).toMatchObject({ intent: 'swap', swaps: [{ key: TROUSER }] });
    expect(ledger.record).toHaveBeenCalledTimes(2);
    expect(ledger.record).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ feature: 'looks.ask', status: 'error', tokensOut: 2384 }),
    );
    expect(ledger.record).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ feature: 'looks.ask', status: 'ok' }),
    );
    // Her words land in memory once.
    expect(lookPrompt.remember).toHaveBeenCalledTimes(1);
  });

  it('fails as ai_invalid_output when the second answer is cut off too, never a third', async () => {
    const { run, generateJson, ledger, lookPrompt } = setup();
    generateJson.mockRejectedValueOnce(cutOff()).mockRejectedValueOnce(cutOff());
    await expect(run('swap the trouser for the dark straight jean')).rejects.toMatchObject({
      code: 'ai_invalid_output',
    });
    expect(generateJson).toHaveBeenCalledTimes(2);
    expect(ledger.record).toHaveBeenCalledTimes(2);
    expect(ledger.record).toHaveBeenCalledWith(expect.objectContaining({ status: 'error' }));
    expect(lookPrompt.remember).not.toHaveBeenCalled();
  });

  it('never asks again after any other failure: cancelled, timed out or blocked', async () => {
    const cancelled = setup();
    cancelled.generateJson.mockRejectedValueOnce(new AiError('cancelled'));
    await expect(cancelled.run('swap the trouser')).rejects.toMatchObject({ code: 'cancelled' });
    expect(cancelled.generateJson).toHaveBeenCalledTimes(1);
    for (const code of ['timeout', 'blocked'] as const) {
      const s = setup();
      s.generateJson.mockRejectedValueOnce(cutOff(code));
      await expect(s.run('swap the trouser')).rejects.toMatchObject({ code: `ai_${code}` });
      expect(s.generateJson).toHaveBeenCalledTimes(1);
      expect(s.ledger.record).toHaveBeenCalledTimes(1);
    }
  });
});

describe('noteWithoutLength', () => {
  it('keeps what a note says beyond the length', () => {
    expect(noteWithoutLength('shorter, darker green')).toBe('darker green');
    expect(noteWithoutLength('a bit shorter and darker')).toBe('darker');
    expect(noteWithoutLength('darker green, cropped')).toBe('darker green');
  });
  it('is empty for a note that was only the length', () => {
    expect(noteWithoutLength('cropped')).toBe('');
    expect(noteWithoutLength('shorter, cropped length')).toBe('');
  });
});
