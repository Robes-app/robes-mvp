import { describe, expect, it } from 'vitest';
import { onboardingAnswers } from './onboarding';

describe('onboarding answers', () => {
  it('keeps her order and drops repeats', () => {
    expect(
      onboardingAnswers({
        identity: 'unspecified',
        styles: ['Utility', 'Minimal', 'Utility'],
        brands: ['COS', 'cos', 'Barbour'],
        colours: { blacks: 1, pinks: -1 },
      }),
    ).toEqual({
      // Prefer not to say is styled as a woman: today's names read in her set (v2).
      genderIdentity: 'unspecified',
      styleArchetypes: ['Off Duty', 'Minimalist'],
      styleBrands: ['COS', 'Barbour'],
      colourFamilies: { blacks: 1, pinks: -1 },
    });
  });

  it('reads her styles for who she is, and caps hers at three', () => {
    expect(
      onboardingAnswers({ identity: 'man', styles: ['Utility', 'Magpie'] }).styleArchetypes,
    ).toEqual(['Utility', 'Eclectic']);
    const four = ['Classic', 'Magpie', 'Romantic', 'Tomboy'];
    expect(() => onboardingAnswers({ identity: 'woman', styles: four })).toThrow();
    expect(
      onboardingAnswers({ styles: four }, { presence: 'woman', current: false }).styleArchetypes,
    ).toEqual(['Classic', 'Magpie', 'Romantic']);
  });

  it('leaves out what she did not answer', () => {
    expect(onboardingAnswers({})).toEqual({
      genderIdentity: undefined,
      styleArchetypes: undefined,
      styleBrands: undefined,
      colourFamilies: undefined,
    });
  });
});
