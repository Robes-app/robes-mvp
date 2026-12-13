import { describe, expect, it } from 'vitest';
import { ImportLinkInput } from './inbox';

const url = (pasted: string) => ImportLinkInput.safeParse({ url: pasted }).data?.url;

describe('ImportLinkInput', () => {
  it('takes the link out of what a shop app’s Share button copies', () => {
    expect(url('Check out this dress on ZARA https://www.zara.com/ie/en/dress-p123.html')).toBe(
      'https://www.zara.com/ie/en/dress-p123.html',
    );
    expect(url('Look at this! https://a.co/d/01PtEUut.')).toBe('https://a.co/d/01PtEUut');
    expect(url('https://www.asos.com/x\nShared from the ASOS app')).toBe('https://www.asos.com/x');
    expect(url('“Harbor sandal” (https://theivyedit.com/products/harbor-platform-sandal)')).toBe(
      'https://theivyedit.com/products/harbor-platform-sandal',
    );
  });

  it('gives a bare shop address its https://', () => {
    expect(url('www.zara.com/ie/en/dress-p123.html')).toBe(
      'https://www.zara.com/ie/en/dress-p123.html',
    );
    expect(url('  dunnesstores.com/jacket/p?skuId=258380 ')).toBe(
      'https://dunnesstores.com/jacket/p?skuId=258380',
    );
  });

  it('leaves a bare link as it was, query and all', () => {
    const kohls = 'https://www.kohls.com/product/prd-7876927/bag.jsp?color=Natural&prdPV=1';
    expect(url(kohls)).toBe(kohls);
  });

  it('still refuses text with no web address, and other schemes', () => {
    for (const pasted of [
      'a blue linen shirt',
      '',
      'ftp://shop.example/x',
      'javascript:alert(1)',
    ]) {
      expect(ImportLinkInput.safeParse({ url: pasted }).success).toBe(false);
    }
  });
});
