import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { UserId } from '../../src/ids';
import { createRepositories } from '../../src/repos';
import { createTestDb, createTestUser, deleteTestUsers } from '../fixtures';

// Rotate on the piece page: the turned photo is a new asset, ready as it is made, and hers alone.
const db = createTestDb();
const repos = createRepositories(db);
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

const turned = (id: string) => ({
  id,
  kind: 'wardrobe' as const,
  bucketKey: `media/x/${id}/master.jpg`,
  width: 1536,
  height: 2048,
  blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
  bytes: 4321,
  renditions: { v: 1, master: { width: 1536, height: 2048 }, widths: [320, 640] },
  hasCutout: true,
});

describe('assets.createRotated', () => {
  it('makes her turned photo, ready, under the id its files were written to', async () => {
    const id = randomUUID();
    await repos.assets.createRotated(ann, turned(id));
    expect(await repos.assets.getForUser(ann, id)).toMatchObject({
      id,
      kind: 'wardrobe',
      status: 'ready',
      width: 1536,
      height: 2048,
      hasCutout: true,
      renditions: { widths: [320, 640] },
    });
  });

  it('is never another woman’s to read', async () => {
    const id = randomUUID();
    await repos.assets.createRotated(ann, turned(id));
    expect(await repos.assets.getForUser(bea, id)).toBeUndefined();
  });
});
