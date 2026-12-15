import { twin, you } from '@robes/copy';
import { expect, test } from 'vitest';
import { homeValues } from './home-sheets';

type Me = NonNullable<Parameters<typeof homeValues>[0]>;
const me = { country: null, homeCity: null } as unknown as Me;

// Native twin: mobile/__tests__/you.test.tsx (Country and Default location rows).
test('the rows read her country and location, else Not yet, and nothing while loading', () => {
  expect(homeValues(undefined)).toEqual({ country: undefined, location: undefined });
  expect(homeValues(me)).toEqual({ country: twin.dnaPage.notYet, location: twin.dnaPage.notYet });
  expect(homeValues({ ...me, country: 'NZ', homeCity: 'Wellington' })).toEqual({
    country: you.account.countries.NZ,
    location: 'Wellington',
  });
});
