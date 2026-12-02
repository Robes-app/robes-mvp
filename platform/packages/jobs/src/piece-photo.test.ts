import { mediaKeys } from '@robes/media';
import { describe, expect, it, vi } from 'vitest';
import { pieceReference, proposalReference } from './piece-photo';

const USER = '11111111-1111-4111-8111-111111111111';
const ASSET = '22222222-2222-4222-8222-222222222222';
const bytes = (s: string) => new TextEncoder().encode(s);

function storage(objects: Record<string, Uint8Array>, broken: string[] = []) {
  return {
    getObject: async (key: string) => {
      if (broken.includes(key)) throw new Error('storage');
      return objects[key] ?? null;
    },
  };
}

describe('pieceReference', () => {
  const master = mediaKeys.master(USER, ASSET);
  const cutout = mediaKeys.cutoutReference(USER, ASSET);

  it('is the cutout on white where one was stored', async () => {
    const s = storage({ [master]: bytes('rectangle'), [cutout]: bytes('cutout') });
    expect(await pieceReference(s, USER, ASSET)).toEqual(bytes('cutout'));
  });

  it('is the rectangle where there is none, or the cutout cannot be read', async () => {
    expect(await pieceReference(storage({ [master]: bytes('rectangle') }), USER, ASSET)).toEqual(
      bytes('rectangle'),
    );
    const s = storage({ [master]: bytes('rectangle'), [cutout]: bytes('cutout') }, [cutout]);
    expect(await pieceReference(s, USER, ASSET)).toEqual(bytes('rectangle'));
  });

  it('is nothing when the piece has no stored photograph', async () => {
    expect(await pieceReference(storage({}), USER, ASSET)).toBeNull();
  });
});

describe('proposalReference', () => {
  const none = { assetId: null, catalogBase: null, picture: null };
  const shop = 'https://cdn.trychannel3.com/p/pump.jpg';
  const image = (type = 'image/jpeg', body = new Uint8Array([1, 2])) =>
    vi.fn(async () => new Response(body, { headers: { 'content-type': type } }));

  it('reads a seed still from the shared catalog, never her own folder', async () => {
    const s = storage({ 'catalog/seeds/xmas-2026/xmas-05-1/master.jpg': bytes('still') });
    const got = await proposalReference(s, USER, {
      ...none,
      assetId: ASSET,
      catalogBase: 'catalog/seeds/xmas-2026/xmas-05-1',
    });
    expect(got).toEqual({ mimeType: 'image/jpeg', data: bytes('still') });
  });

  it('reads a found crop as her piece photo', async () => {
    const s = storage({ [mediaKeys.master(USER, ASSET)]: bytes('crop') });
    expect(await proposalReference(s, USER, { ...none, assetId: ASSET })).toEqual({
      mimeType: 'image/jpeg',
      data: bytes('crop'),
    });
  });

  it('fetches a Shop picture from the catalogue CDN, as the type it is', async () => {
    const fetcher = image('image/png');
    const got = await proposalReference(storage({}), USER, { ...none, picture: shop }, fetcher);
    expect(got?.mimeType).toBe('image/png');
    expect(fetcher).toHaveBeenCalledWith(shop, expect.objectContaining({ redirect: 'error' }));
  });

  it('is nothing for another host, a page that is not a picture, or a failure', async () => {
    const s = storage({});
    const fetcher = image();
    expect(
      await proposalReference(s, USER, { ...none, picture: 'https://evil.example/a.jpg' }, fetcher),
    ).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(
      await proposalReference(s, USER, { ...none, picture: shop }, image('text/html')),
    ).toBeNull();
    const down = vi.fn(async () => {
      throw new Error('network');
    });
    expect(await proposalReference(s, USER, { ...none, picture: shop }, down)).toBeNull();
    expect(
      await proposalReference(s, USER, {
        ...none,
        assetId: ASSET,
        catalogBase: 'media/elsewhere',
      }),
    ).toBeNull();
    expect(await proposalReference(s, USER, none)).toBeNull();
  });
});
