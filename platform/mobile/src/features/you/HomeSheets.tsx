import { queryKeys, useApiMutation } from '@robes/api-client/react';
import type { Me } from '@robes/contracts';
import { twin, ui, you } from '@robes/copy';
import { COUNTRIES } from '@robes/core/country';
import { ErrorText, Field, Sheet, Text } from '@robes/ui-native';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { errorMessage } from '@/lib/errors';
import { Option } from './Option';

const copy = you.account;

export type HomeSheetKind = 'country' | 'location';

// What each row reads at rest: her country's name, her default location, or "Not yet".
export function homeValues(me: Me | undefined) {
  if (!me) return { country: undefined, location: undefined };
  return {
    country: me.country ? copy.countries[me.country] : twin.dnaPage.notYet,
    location: me.homeCity || twin.dnaPage.notYet,
  };
}

function useSaveMe(onSaved?: () => void) {
  const queryClient = useQueryClient();
  return useApiMutation('me.update', {
    onSuccess: (next) => {
      queryClient.setQueryData(queryKeys.call('me.get'), next);
      // Her facts open in her country's units.
      void queryClient.invalidateQueries({ queryKey: queryKeys.call('me.dna.get') });
      onSaved?.();
    },
  });
}

// Account's Country and Default location drawers, as Style DNA's (a tap saves, Done closes).
// Web twin: app/(app)/you/home-sheets.tsx.
export function HomeSheet({
  me,
  kind,
  onClose,
}: {
  me: Me;
  kind: HomeSheetKind | null;
  onClose: () => void;
}) {
  return (
    <>
      <Sheet
        open={kind === 'country'}
        onClose={onClose}
        title={copy.country}
        closeLabel={ui.done}
        testID="country-sheet"
      >
        <CountryBody me={me} />
      </Sheet>
      <LocationSheet me={me} open={kind === 'location'} onClose={onClose} />
    </>
  );
}

function CountryBody({ me }: { me: Me }) {
  const save = useSaveMe();
  return (
    <View className="gap-4 pb-6">
      <Text tone="muted">{copy.countryHint}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={copy.country} className="gap-2">
        {COUNTRIES.map((c) => (
          <Option
            key={c}
            name={copy.countries[c] ?? c}
            desc=""
            on={me.country === c}
            onPress={() => {
              if (c !== me.country) save.mutate({ input: { country: c } });
            }}
          />
        ))}
      </View>
      {save.isError ? <ErrorText>{errorMessage(save.error)}</ErrorText> : null}
    </View>
  );
}

// Her words are saved as the drawer closes (Done, a swipe, the return key); a failed save keeps it
// open on the error.
function LocationSheet({ me, open, onClose }: { me: Me; open: boolean; onClose: () => void }) {
  const [city, setCity] = useState(me.homeCity ?? '');
  const save = useSaveMe(onClose);
  const { reset } = save;
  // Each opening starts from what is saved.
  useEffect(() => {
    if (!open) return;
    setCity(me.homeCity ?? '');
    reset();
  }, [open, me.homeCity, reset]);
  const close = () => {
    if (city.trim() === (me.homeCity ?? '')) onClose();
    else save.mutate({ input: { homeCity: city.trim() } });
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title={copy.homeCity}
      closeLabel={ui.done}
      testID="location-sheet"
    >
      <View className="gap-4 pb-6">
        <Text tone="muted">{copy.homeCityHint}</Text>
        <Field
          label={copy.homeCity}
          labelHidden
          value={city}
          onChangeText={setCity}
          maxLength={120}
          textContentType="addressCity"
          returnKeyType="done"
          onSubmitEditing={close}
          autoFocus
        />
        {save.isError ? <ErrorText>{errorMessage(save.error)}</ErrorText> : null}
      </View>
    </Sheet>
  );
}
