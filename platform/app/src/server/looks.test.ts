import { verifiedUserId } from '@robes/db';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('./db', () => ({ repos: { assets: { getManyForUser: vi.fn(async () => []) } } }));
vi.mock('./media', () => ({ mediaDelivery: {} }));
vi.mock('./jobs', () => ({ startJob: vi.fn() }));
vi.mock('./model', () => ({ ensureRobesModels: vi.fn() }));
vi.mock('./renders', () => ({ requestRender: vi.fn() }));

const { toIdeas } = await import('./looks');
const her = verifiedUserId('22222222-2222-4222-8222-222222222222');
const row = (id: string, data: unknown) => ({
  id,
  title: 'Camel coat',
  subtitle: null,
  data,
  generationJobId: null,
  savedAt: null,
  expiresAt: null,
  createdAt: new Date('2026-12-11T10:00:00Z'),
});

describe('her ideas', () => {
  it('leaves out a record that does not read as an idea, never failing the rest (11 Dec 2026)', async () => {
    const idea = row('11111111-1111-4111-8111-111111111111', {
      anchor: { type: 'text', label: 'Camel coat' },
      fallback: false,
      wearer: 'woman',
      ways: [],
      images: [],
    });
    // A stylist's set record as sends before 11 Dec wrote it.
    const stray = row('33333333-3333-4333-8333-333333333333', {
      source: 'stylist',
      mode: 'piece',
      prompt: null,
      anchor: null,
    });
    const ideas = await toIdeas(her, [stray, idea] as never);
    expect(ideas.map((i) => i.id)).toEqual([idea.id]);
  });
});
