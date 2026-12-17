import { verifiedUserId } from '@robes/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const repos = {
  looks: { get: vi.fn() },
  capacity: { isExhausted: vi.fn() },
  consents: { current: vi.fn(), record: vi.fn() },
};
const startJob = vi.fn();
vi.mock('./db', () => ({ repos }));
vi.mock('./jobs', () => ({ startJob }));
vi.mock('./looks-entity', () => ({ toLook: vi.fn(), toLooks: vi.fn() }));
vi.mock('./model', () => ({ ensureRobesModels: vi.fn() }));
vi.mock('./picture-note', () => ({ writePictureNote: vi.fn() }));
vi.mock('./plan', () => ({ todayIn: vi.fn() }));

const { restyleLook } = await import('./look-states');
const her = verifiedUserId('22222222-2222-4222-8222-222222222222');
const id = '33333333-3333-4333-8333-333333333333';
const req = new Request('https://app.test/api/v1/looks/x/restyle', { method: 'POST' });
const look = (source: string) => ({ id, status: 'suggested', setId: id, source });

beforeEach(() => {
  vi.clearAllMocks();
  repos.capacity.isExhausted.mockResolvedValue(false);
  repos.consents.current.mockResolvedValue({ ai_processing: true });
  startJob.mockResolvedValue({ jobId: id, status: 'queued' });
});

// A stylist's look (plan 2026-12-10-stylist-first-looks) carries a set record but no brief.
describe('restyling a suggestion', () => {
  it('restyles one Robes generated', async () => {
    repos.looks.get.mockResolvedValue(look('generated'));
    await expect(restyleLook(her, req, id)).resolves.toMatchObject({ jobId: id });
  });

  it('starts nothing before her yes to Google Gemini', async () => {
    repos.looks.get.mockResolvedValue(look('generated'));
    repos.consents.current.mockResolvedValue({});
    await expect(restyleLook(her, req, id)).rejects.toMatchObject({ code: 'forbidden' });
    expect(startJob).not.toHaveBeenCalled();
  });

  it('refuses a stylist’s look: there is no brief to style it again from', async () => {
    repos.looks.get.mockResolvedValue(look('stylist'));
    await expect(restyleLook(her, req, id)).rejects.toMatchObject({ code: 'conflict' });
    expect(startJob).not.toHaveBeenCalled();
  });
});
