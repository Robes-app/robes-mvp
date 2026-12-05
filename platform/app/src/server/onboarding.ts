import type { CompleteOnboardingInput, SaveOnboardingInput } from '@robes/contracts';
import { cleanPalette } from '@robes/core/colour';
import type { FirstRunProgress, OnboardingAnswers } from '@robes/db';
import { storedStyleTypes } from './style-types';

const dedupe = (list: readonly string[] | undefined): string[] | undefined =>
  list?.filter((n, i) => list.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === i);

// Who she said she is, for reading her styles: what this request says, else what is on file.
type StyleContext = { presence?: string | null; current?: boolean };
const styles = (list: readonly string[] | undefined, at: StyleContext) =>
  list && storedStyleTypes(list, at.presence, at.current ?? true);

// Getting to know you, as the profile stores it: her order kept, repeats dropped, only known
// colour families, her styles in her wearer's set and capped (twin of updateStyleDna's cleaning).
export function onboardingAnswers(
  input: CompleteOnboardingInput,
  at: StyleContext = {},
): OnboardingAnswers {
  const colours = input.colours ? cleanPalette({ fam: input.colours }).fam : undefined;
  return {
    genderIdentity: input.identity,
    styleArchetypes: styles(input.styles, { ...at, presence: input.identity ?? at.presence }),
    styleBrands: dedupe(input.brands),
    colourFamilies: colours as OnboardingAnswers['colourFamilies'],
  };
}

// The eight-step flow as she goes, as the profile stores it (cleaned as on the finish).
export function firstRunProgress(
  input: SaveOnboardingInput,
  at: StyleContext = {},
): FirstRunProgress {
  return {
    step: input.step,
    skipped: input.skipped,
    genderIdentity: input.identity,
    styleArchetypes: styles(input.styles, { ...at, presence: input.identity ?? at.presence }),
    styleBrands: dedupe(input.brands),
  };
}
