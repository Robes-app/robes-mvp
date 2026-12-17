import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const profile = vi.fn();
const createWish = vi.fn();
const record = vi.fn();
const fresh = vi.fn();
vi.mock('./db', () => ({
  repos: {
    profiles: { get: profile },
    wishlist: { createFromShop: createWish },
    shopProducts: { record, fresh },
  },
}));
vi.mock('./wishlist', () => ({ toWish: vi.fn(async (_u: unknown, row: unknown) => row) }));
vi.mock('./env', () => ({ env: {} }));

const { searchShop, shopProduct, wishFromShop } = await import('./shop');
const { CatalogueError } = await import('@robes/jobs');

const userId = 'u1' as never;
const item = (id: string, brand: string, price: number, category = 'Tops') => ({
  id,
  name: id,
  brand,
  category,
  price,
  currency: 'EUR',
  retailer: 'cos.com',
  domain: 'cos.com',
  url: `https://buy.trychannel3.com/${id}`,
  image: null,
});
const her = (over: Record<string, unknown> = {}) => ({
  currency: 'EUR',
  timezone: 'Europe/Dublin',
  genderIdentity: 'woman',
  styleBrands: ['COS'],
  investmentLevel: 'under_500',
  ...over,
});

const IE = { country: 'IE', currency: 'EUR' };
const down = () => ({
  product: vi.fn(async () => {
    throw new CatalogueError('unreachable');
  }),
});

beforeEach(() => {
  record.mockReset();
  fresh.mockReset();
  fresh.mockResolvedValue(undefined);
});

describe('searchShop', () => {
  beforeEach(() => profile.mockReset());

  it('asks within her level and market, and leads with her brands', async () => {
    profile.mockResolvedValue(her());
    const catalogue = {
      brandIdsFor: vi.fn(async () => ['VYIB']),
      search: vi.fn(async (s: { brandIds?: readonly string[] }) =>
        s.brandIds
          ? [item('cos-tee', 'COS', 35)]
          : [
              item('zara-tee', 'Zara', 20),
              item('cos-tee', 'COS', 35),
              item('bag', 'Mango', 300, 'Bags'),
            ],
      ),
    };
    const out = await searchShop(userId, 'white tee', catalogue as never);
    expect(out.items.map((i) => i.id)).toEqual(['cos-tee', 'zara-tee']);
    // What she was shown is remembered for her market, for the heart and the page.
    expect(record).toHaveBeenCalledWith(IE, out.items);
    expect(catalogue.brandIdsFor).toHaveBeenCalledWith(['COS'], { country: 'IE', currency: 'EUR' });
    expect(catalogue.search).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'white tee', maxPrice: 125, gender: 'female', limit: 30 }),
    );
  });
  it('follows her currency and asks once when she named no brand it carries', async () => {
    profile.mockResolvedValue(
      her({ currency: 'AUD', timezone: 'Australia/Sydney', genderIdentity: 'non_binary' }),
    );
    const catalogue = { brandIdsFor: vi.fn(async () => []), search: vi.fn(async () => []) };
    await searchShop(userId, 'coat', catalogue as never);
    expect(catalogue.search).toHaveBeenCalledTimes(1);
    expect(catalogue.search).toHaveBeenCalledWith(
      expect.objectContaining({ market: { country: 'AU', currency: 'AUD' }, gender: null }),
    );
  });
  it('is shut without a catalogue', async () => {
    await expect(searchShop(userId, 'coat')).rejects.toMatchObject({ code: 'disabled' });
  });
  it('still answers when remembering the results fails', async () => {
    profile.mockResolvedValue(her());
    record.mockRejectedValue(new Error('pool full'));
    const catalogue = {
      brandIdsFor: vi.fn(async () => []),
      search: vi.fn(async () => [item('zara-tee', 'Zara', 20)]),
    };
    await expect(searchShop(userId, 'tee', catalogue as never)).resolves.toMatchObject({
      items: [{ id: 'zara-tee' }],
    });
  });
  it('answers in the product voice when the catalogue fails', async () => {
    profile.mockResolvedValue(her());
    const catalogue = {
      brandIdsFor: vi.fn(async () => []),
      search: vi.fn(async () => {
        throw new CatalogueError('status_402');
      }),
    };
    await expect(searchShop(userId, 'coat', catalogue as never)).rejects.toMatchObject({
      code: 'capacity',
    });
  });
});

describe('shopProduct', () => {
  beforeEach(() => profile.mockReset());

  it('reads the piece in her market, as the catalogue has it now', async () => {
    profile.mockResolvedValue(her());
    const catalogue = { product: vi.fn(async () => item('cos-tee', 'COS', 35)) };
    await expect(shopProduct(userId, 'cos-tee', catalogue as never)).resolves.toMatchObject({
      id: 'cos-tee',
      price: 35,
    });
    expect(catalogue.product).toHaveBeenCalledWith('cos-tee', IE);
    expect(record).toHaveBeenCalledWith(IE, [item('cos-tee', 'COS', 35)]);
  });
  it('asks the catalogue first even when it remembers the piece', async () => {
    profile.mockResolvedValue(her());
    fresh.mockResolvedValue(item('cos-tee', 'COS', 30));
    const catalogue = { product: vi.fn(async () => item('cos-tee', 'COS', 35)) };
    await expect(shopProduct(userId, 'cos-tee', catalogue as never)).resolves.toMatchObject({
      price: 35,
    });
  });
  it('stands on the piece as Robes read it within the hour when the catalogue fails', async () => {
    profile.mockResolvedValue(her());
    fresh.mockResolvedValue(item('cos-tee', 'COS', 35));
    await expect(shopProduct(userId, 'cos-tee', down() as never)).resolves.toMatchObject({
      id: 'cos-tee',
      price: 35,
    });
    expect(fresh).toHaveBeenCalledWith('cos-tee', IE);
  });
  it('finds nothing above her level, or that the catalogue no longer holds', async () => {
    profile.mockResolvedValue(her());
    const dear = { product: vi.fn(async () => item('bag', 'Mango', 300, 'Bags')) };
    await expect(shopProduct(userId, 'bag', dear as never)).rejects.toMatchObject({
      code: 'not_found',
    });
    const gone = { product: vi.fn(async () => null) };
    await expect(shopProduct(userId, 'x', gone as never)).rejects.toMatchObject({
      code: 'not_found',
    });
  });
  it('is shut without a catalogue, and answers in the product voice when it fails', async () => {
    await expect(shopProduct(userId, 'x')).rejects.toMatchObject({ code: 'disabled' });
    profile.mockResolvedValue(her());
    const down = {
      product: vi.fn(async () => {
        throw new CatalogueError('status_500');
      }),
    };
    await expect(shopProduct(userId, 'x', down as never)).rejects.toMatchObject({
      code: 'capacity',
    });
  });
});

describe('wishFromShop', () => {
  beforeEach(() => {
    profile.mockReset();
    createWish.mockReset();
    createWish.mockImplementation(async (_u: unknown, wish: unknown) => wish);
  });

  it('files the piece as the catalogue has it now', async () => {
    profile.mockResolvedValue(her());
    const catalogue = { product: vi.fn(async () => item('cos-tee', 'COS', 35)) };
    await wishFromShop(userId, 'cos-tee', catalogue as never);
    expect(catalogue.product).toHaveBeenCalledWith('cos-tee', IE);
    expect(createWish).toHaveBeenCalledWith(userId, 'cos-tee', {
      label: 'cos-tee',
      category: 'Tops',
      brand: 'COS',
      price: 35,
      currency: 'EUR',
      sourceUrl: 'https://buy.trychannel3.com/cos-tee',
      sourceLabel: 'cos.com',
      pictureUrl: null,
    });
  });
  it('files nothing above her level, or that the catalogue no longer holds', async () => {
    profile.mockResolvedValue(her());
    const dear = { product: vi.fn(async () => item('bag', 'Mango', 300, 'Bags')) };
    await expect(wishFromShop(userId, 'bag', dear as never)).rejects.toMatchObject({
      code: 'not_found',
    });
    const gone = { product: vi.fn(async () => null) };
    await expect(wishFromShop(userId, 'x', gone as never)).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(createWish).not.toHaveBeenCalled();
  });
  it('files the piece as her search just showed it, without asking the catalogue again', async () => {
    profile.mockResolvedValue(her());
    fresh.mockResolvedValue(item('cos-tee', 'COS', 35));
    const catalogue = down();
    await wishFromShop(userId, 'cos-tee', catalogue as never);
    expect(catalogue.product).not.toHaveBeenCalled();
    expect(createWish).toHaveBeenCalledWith(
      userId,
      'cos-tee',
      expect.objectContaining({ price: 35, sourceUrl: 'https://buy.trychannel3.com/cos-tee' }),
    );
  });
  it('trusts no remembered record that is not the piece asked for', async () => {
    profile.mockResolvedValue(her());
    fresh.mockResolvedValue({ ...item('other', 'COS', 35) });
    await expect(wishFromShop(userId, 'cos-tee', down() as never)).rejects.toMatchObject({
      code: 'capacity',
    });
    fresh.mockResolvedValue({ id: 'cos-tee', name: 'cos-tee', url: 'http://not-https' });
    await expect(wishFromShop(userId, 'cos-tee', down() as never)).rejects.toMatchObject({
      code: 'capacity',
    });
    expect(createWish).not.toHaveBeenCalled();
  });
  it('holds a remembered piece to her level as well', async () => {
    profile.mockResolvedValue(her());
    fresh.mockResolvedValue(item('bag', 'Mango', 300, 'Bags'));
    await expect(wishFromShop(userId, 'bag', down() as never)).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(createWish).not.toHaveBeenCalled();
  });
  it('answers busy when the catalogue fails and Robes has not seen the piece', async () => {
    profile.mockResolvedValue(her());
    await expect(wishFromShop(userId, 'cos-tee', down() as never)).rejects.toMatchObject({
      code: 'capacity',
    });
    expect(createWish).not.toHaveBeenCalled();
  });
});
