import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { UserId } from '../../src/ids';
import { createRepositories, createSystemRepositories } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

const db = createTestDb();
const { wardrobe, assets } = createRepositories(db);
const { pieces, detailReread, assets: processing } = createSystemRepositories(db);
let ann: UserId;
let bea: UserId;

beforeAll(async () => {
  ann = await createTestUser(db);
  bea = await createTestUser(db);
});
afterAll(async () => {
  await deleteTestUsers(db, ann, bea);
  await db.destroy();
});

const dna = async (userId: UserId, id: string) =>
  (await wardrobe.get(userId, id))?.itemDna as Record<string, unknown>;

// A filed piece with a rendered photograph of hers in the bucket.
async function filed(userId: UserId, itemDna: Record<string, unknown> = {}) {
  const asset = await assets.createPending(userId, {
    kind: 'wardrobe',
    contentType: 'image/jpeg',
    bytes: 1000,
  });
  await processing.markReady(asset.id, {
    bucketKey: `media/${userId}/${asset.id}/master.jpg`,
    width: 800,
    height: 1000,
    blurhash: 'L',
    renditions: { v: 1, master: { width: 800, height: 1000 }, widths: [320] },
  });
  const piece = await wardrobe.create(userId, { label: 'Taupe coat', imageAssetId: asset.id });
  await db
    .updateTable('wardrobeItems')
    .set({ itemDna: JSON.stringify(itemDna) })
    .where('id', '=', piece.id)
    .execute();
  return piece;
}

const read = {
  label: 'Taupe coat',
  categoryL2: null,
  categoryL3: null,
  category: 'Outerwear',
  color: null,
  colourShade: null,
  colourExtra: [],
  print: null,
  material: null,
  brand: null,
  price: null,
  currency: null,
  size: null,
  notes: null,
};

describe("a piece's defining detail", () => {
  it('her words sit beside the read, marked hers, and leave the rest of it alone', async () => {
    const piece = await filed(ann, {
      structural_dna: { silhouette_fit: ['Longline'], defining_detail: 'Padded shoulder' },
      colour_check: true,
    });
    expect(await wardrobe.setDetail(ann, piece.id, 'Strong extended shoulder')).toBe(true);
    expect(await dna(ann, piece.id)).toEqual({
      structural_dna: { silhouette_fit: ['Longline'], defining_detail: 'Strong extended shoulder' },
      colour_check: true,
      detail_hers: true,
    });
    // Cleared is an answer too: gone, and still hers.
    await wardrobe.setDetail(ann, piece.id, null);
    expect(await dna(ann, piece.id)).toEqual({
      structural_dna: { silhouette_fit: ['Longline'] },
      colour_check: true,
      detail_hers: true,
    });
  });

  it('is hers alone to change', async () => {
    const piece = await filed(ann, { structural_dna: { defining_detail: 'Padded shoulder' } });
    expect(await wardrobe.setDetail(bea, piece.id, 'Not yours')).toBe(false);
    expect(await dna(ann, piece.id)).toEqual({
      structural_dna: { defining_detail: 'Padded shoulder' },
    });
  });

  it('a later read of the photo never writes over her answer', async () => {
    const piece = await filed(ann, {});
    await wardrobe.setDetail(ann, piece.id, 'Strong extended shoulder');
    await pieces.apply(ann, piece.id, {
      ...read,
      itemDna: {
        structural_dna: { silhouette_fit: ['Longline'], defining_detail: 'Notch lapel' },
        detail_read: true,
        prompt_version: 6,
      },
    });
    expect(await dna(ann, piece.id)).toMatchObject({
      structural_dna: { silhouette_fit: ['Longline'], defining_detail: 'Strong extended shoulder' },
      detail_hers: true,
      prompt_version: 6,
    });
    // One she cleared stays cleared.
    const cleared = await filed(ann, {});
    await wardrobe.setDetail(ann, cleared.id, null);
    await pieces.apply(ann, cleared.id, {
      ...read,
      itemDna: { structural_dna: { defining_detail: 'Notch lapel' }, detail_read: true },
    });
    expect((await dna(ann, cleared.id)).structural_dna).toEqual({});
  });
});

describe('the one-off re-read of what an older piece lacks', () => {
  // A piece with everything the drawing prompts read: no re-read due.
  const whole = {
    structural_dna: { silhouette_fit: ['Longline'] },
    detail_read: true,
  };
  const coloured = async (userId: UserId, itemDna: Record<string, unknown>) => {
    const piece = await filed(userId, itemDna);
    await wardrobe.update(userId, piece.id, { colourShade: 'camel' });
    return piece;
  };
  async function allDue() {
    const due = [];
    for (let afterId: string | undefined; ; ) {
      const page = await detailReread.due({ limit: 2, afterId });
      if (page.length === 0) break;
      due.push(...page);
      afterId = page.at(-1)?.id;
    }
    return due;
  }

  it('is due for a piece lacking a detail, a shape or a colour, with her photograph in the bucket', async () => {
    const old = await coloured(ann, { structural_dna: { silhouette_fit: ['Longline'] } });
    // A pasted link's piece (receipt-photo v2): a colour, no shape, no detail.
    const link = await coloured(ann, {});
    // Brought over from the legacy app: nothing at all.
    const legacy = await filed(ann, {});
    // Her own detail, but no shape: due for the shape alone.
    const hers = await coloured(ann, {});
    await wardrobe.setDetail(ann, hers.id, 'Bold lapel');
    const complete = await coloured(ann, whole);
    const asked = await filed(ann, { fill_read: true });
    const noPhoto = await wardrobe.create(ann, { label: 'No photo' });
    const reading = await wardrobe.create(ann, { label: 'Reading', status: 'reading' });
    const gone = await filed(ann, {});
    await wardrobe.remove(ann, gone.id);
    const theirs = await filed(bea, {});

    const due = await allDue();
    const ids = due.map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining([old.id, link.id, legacy.id, hers.id, theirs.id]));
    for (const not of [complete, asked, noPhoto, reading, gone]) expect(ids).not.toContain(not.id);
    const of = (id: string) => due.find((p) => p.id === id);
    expect(of(old.id)).toMatchObject({
      userId: ann,
      label: 'Taupe coat',
      imageAssetId: expect.any(String),
      needsDetail: true,
      needsShape: false,
      needsColour: false,
    });
    expect(of(link.id)).toMatchObject({ needsDetail: true, needsShape: true, needsColour: false });
    expect(of(legacy.id)).toMatchObject({ needsDetail: true, needsShape: true, needsColour: true });
    expect(of(hers.id)).toMatchObject({ needsDetail: false, needsShape: true, needsColour: false });
    const count = await detailReread.count();
    expect(count.pieces).toBeGreaterThanOrEqual(5);
    expect(count.users).toBeGreaterThanOrEqual(2);
  });

  it('adds what was missing and nothing else, once', async () => {
    const piece = await filed(ann, { formality: 'smart', material_check: true });
    const before = await wardrobe.get(ann, piece.id);
    expect(
      await detailReread.fill(
        ann,
        piece.id,
        {
          detail: 'Strong padded shoulder',
          shape: ['Longline', 'Relaxed'],
          colour: {
            color: 'Camel',
            colourShade: 'camel',
            colourExtra: [],
            print: null,
            check: true,
          },
        },
        true,
      ),
    ).toBe(true);
    const after = await wardrobe.get(ann, piece.id);
    expect(after?.itemDna).toEqual({
      structural_dna: {
        silhouette_fit: ['Longline', 'Relaxed'],
        defining_detail: 'Strong padded shoulder',
      },
      formality: 'smart',
      material_check: true,
      colour_check: true,
      detail_read: true,
      fill_read: true,
    });
    expect(after).toMatchObject({ colourShade: 'camel', color: expect.any(String) });
    // Every other column of hers is as it was.
    const pick = (p: typeof before) => {
      const { itemDna: _a, updatedAt: _b, color: _c, colourShade: _d, ...rest } = p ?? {};
      return rest;
    };
    expect(pick(after)).toEqual(pick(before));
    expect((await allDue()).map((p) => p.id)).not.toContain(piece.id);
  });

  it('marks a piece whose photograph told nothing as asked, and files nothing', async () => {
    const piece = await filed(ann, { structural_dna: { silhouette_fit: ['Slim'] } });
    expect(
      await detailReread.fill(ann, piece.id, { detail: null, shape: [], colour: null }, true),
    ).toBe(true);
    expect(await dna(ann, piece.id)).toEqual({
      structural_dna: { silhouette_fit: ['Slim'] },
      detail_read: true,
      fill_read: true,
    });
    expect((await allDue()).map((p) => p.id)).not.toContain(piece.id);
  });

  it('never writes over a detail, a shape or a colour already there, or a detail she answered', async () => {
    const has = await coloured(ann, {
      structural_dna: { silhouette_fit: ['Cropped'], defining_detail: 'Bold lapel' },
    });
    const colour = {
      color: 'Navy',
      colourShade: 'navy',
      colourExtra: ['optic'],
      print: 'stripe',
      check: true,
    };
    await detailReread.fill(
      ann,
      has.id,
      { detail: 'Strong padded shoulder', shape: ['Longline'], colour },
      true,
    );
    const kept = await wardrobe.get(ann, has.id);
    expect(kept?.itemDna).toMatchObject({
      structural_dna: { silhouette_fit: ['Cropped'], defining_detail: 'Bold lapel' },
    });
    expect(kept?.itemDna).not.toHaveProperty('colour_check');
    expect(kept).toMatchObject({ colourShade: 'camel', colourExtra: [], print: null });

    const hers = await filed(ann, {});
    await wardrobe.setDetail(ann, hers.id, null);
    expect(
      await detailReread.fill(
        ann,
        hers.id,
        { detail: 'Strong padded shoulder', shape: ['Longline'], colour: null },
        false,
      ),
    ).toBe(true);
    // Her cleared detail stays cleared; the shape, which she never answered, is added.
    expect(await dna(ann, hers.id)).toEqual({
      structural_dna: { silhouette_fit: ['Longline'] },
      detail_hers: true,
      fill_read: true,
    });
  });

  it("never writes to another user's piece", async () => {
    const piece = await filed(ann, {});
    expect(
      await detailReread.fill(
        bea,
        piece.id,
        { detail: 'Strong padded shoulder', shape: ['Longline'], colour: null },
        true,
      ),
    ).toBe(false);
    expect(await dna(ann, piece.id)).toEqual({});
  });
});

describe("a piece's length, as she set it (plan 2026-12-08-piece-length)", () => {
  it('sits beside the read, and clearing takes it out', async () => {
    const piece = await filed(ann, { structural_dna: { silhouette_fit: ['Midi length'] } });
    expect(await wardrobe.setLength(ann, piece.id, 'ankle')).toBe(true);
    expect(await dna(ann, piece.id)).toEqual({
      structural_dna: { silhouette_fit: ['Midi length'] },
      length_hers: 'ankle',
    });
    await wardrobe.setLength(ann, piece.id, null);
    expect(await dna(ann, piece.id)).toEqual({
      structural_dna: { silhouette_fit: ['Midi length'] },
    });
  });

  it('is hers alone to change, from the page or the look prompt', async () => {
    const piece = await filed(ann, {});
    expect(await wardrobe.setLength(bea, piece.id, 'midi')).toBe(false);
    expect(await pieces.setLength(bea, piece.id, 'midi')).toBe(false);
    expect(await pieces.setLength(ann, piece.id, 'knee')).toBe(true);
    expect(await dna(ann, piece.id)).toEqual({ length_hers: 'knee' });
  });

  it('renames her piece to agree with a length she said, hers alone', async () => {
    const piece = await filed(ann, {});
    expect(await pieces.rename(bea, piece.id, 'Not yours')).toBe(false);
    expect(await pieces.rename(ann, piece.id, 'Cropped jeans')).toBe(true);
    expect((await wardrobe.get(ann, piece.id))?.label).toBe('Cropped jeans');
  });

  it('a later read of the photo never writes over it', async () => {
    const piece = await filed(ann, {});
    await wardrobe.setLength(ann, piece.id, 'ankle');
    await pieces.apply(ann, piece.id, {
      ...read,
      itemDna: { structural_dna: { silhouette_fit: ['Midi length'] }, detail_read: true },
    });
    expect(await dna(ann, piece.id)).toMatchObject({ length_hers: 'ankle' });
  });
});
