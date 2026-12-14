import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { UserId } from '../../src/ids';
import { createRepositories, createSystemRepositories } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

// Rotate on the piece page: RenditionFn hands the turned photograph to her piece once it is
// ready, and only while the piece still shows the photo it was turned from.
const db = createTestDb();
const repos = createRepositories(db);
const { assets: processing } = createSystemRepositories(db);
let ann: UserId;
let bea: UserId;

beforeAll(async () => {
  ann = await createTestUser(db, 'Ann Rotate');
  bea = await createTestUser(db, 'Bea Rotate');
});
afterAll(async () => {
  await deleteTestUsers(db, ann, bea);
  await db.destroy();
});

const photo = async (userId: UserId) =>
  (
    await repos.assets.createPending(userId, {
      kind: 'wardrobe',
      contentType: 'image/jpeg',
      bytes: 1000,
    })
  ).id;

async function pieceWith(userId: UserId, assetId: string) {
  const piece = await repos.wardrobe.create(userId, { label: 'Black jeans' });
  await repos.wardrobe.setPhoto(userId, piece.id, assetId);
  return piece.id;
}

const imageOf = async (userId: UserId, id: string) =>
  (await repos.wardrobe.get(userId, id))?.imageAssetId;

describe('assets.adoptTurned', () => {
  it('gives her piece the turned photograph', async () => {
    const from = await photo(ann);
    const to = await photo(ann);
    const piece = await pieceWith(ann, from);
    expect(await processing.adoptTurned(ann, piece, from, to)).toBe(true);
    expect(await imageOf(ann, piece)).toBe(to);
  });

  it('leaves a photo she replaced meanwhile where it is', async () => {
    const from = await photo(ann);
    const replaced = await photo(ann);
    const to = await photo(ann);
    const piece = await pieceWith(ann, from);
    await repos.wardrobe.setPhoto(ann, piece, replaced);
    expect(await processing.adoptTurned(ann, piece, from, to)).toBe(false);
    expect(await imageOf(ann, piece)).toBe(replaced);
  });

  it('never touches another woman’s piece', async () => {
    const from = await photo(bea);
    const to = await photo(ann);
    const piece = await pieceWith(bea, from);
    expect(await processing.adoptTurned(ann, piece, from, to)).toBe(false);
    expect(await imageOf(bea, piece)).toBe(from);
  });
});
