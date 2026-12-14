import { queryKeys, useApi, useApiMutation } from '@robes/api-client/react';
import type { Me } from '@robes/contracts';
import { you } from '@robes/copy';
import { COUNTRIES, type Country } from '@robes/core/country';
import { Button, ErrorText, Eyebrow, Field, Pill, PrimaryScope, Text } from '@robes/ui-native';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { LoadingScreen } from '@/components/LoadingScreen';
import { Unrecorded } from '@/components/Unrecorded';
import { errorMessage } from '@/lib/errors';

const copy = you.account;

function AccountForm({ me }: { me: Me }) {
  const queryClient = useQueryClient();
  const [firstName, setFirstName] = useState(me.firstName ?? '');
  const [lastName, setLastName] = useState(me.lastName ?? '');
  const [homeCity, setHomeCity] = useState(me.homeCity ?? '');
  const [country, setCountry] = useState<Country | null>(me.country);
  const update = useApiMutation('me.update', {
    onSuccess: (next) => {
      queryClient.setQueryData(queryKeys.call('me.get'), next);
      // Her facts open in her country's units.
      void queryClient.invalidateQueries({ queryKey: queryKeys.call('me.dna.get') });
    },
  });
  return (
    // iOS insets the scroll by the keyboard, so the field she is typing in stays in view.
    <ScrollView
      contentContainerClassName="gap-4 px-6 pt-6 pb-12"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Field
        label={copy.firstName}
        value={firstName}
        onChangeText={setFirstName}
        maxLength={60}
        autoComplete="given-name"
      />
      <Field
        label={copy.lastName}
        value={lastName}
        onChangeText={setLastName}
        maxLength={60}
        autoComplete="family-name"
      />
      <Field
        label={copy.homeCity}
        value={homeCity}
        onChangeText={setHomeCity}
        maxLength={120}
        hint={copy.homeCityHint}
      />
      {/* Her home country. Web twin: you/account/account-form.tsx. */}
      <View accessibilityRole="radiogroup" accessibilityLabel={copy.country} className="gap-2">
        <Eyebrow>{copy.country}</Eyebrow>
        <View className="flex-row flex-wrap gap-2">
          {COUNTRIES.map((c) => (
            <Pill key={c} selected={country === c} onPress={() => setCountry(c)}>
              {copy.countries[c] ?? c}
            </Pill>
          ))}
        </View>
        <Text size="small" tone="muted">
          {copy.countryHint}
        </Text>
      </View>
      {/* Her email never shows in a screen recording. Web twin: you/account/account-form.tsx. */}
      <Unrecorded>
        <Field label={copy.email} value={me.email} editable={false} hint={copy.emailHint} />
      </Unrecorded>
      {update.isError ? <ErrorText>{errorMessage(update.error)}</ErrorText> : null}
      {update.isSuccess ? <Text tone="success">{copy.saved}</Text> : null}
      <PrimaryScope>
        <Button
          onPress={() =>
            update.mutate({
              input: {
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                homeCity: homeCity.trim(),
                // Sent only once she picks one, so a country read from her timezone stays a guess.
                ...(country && country !== me.country ? { country } : {}),
              },
            })
          }
          disabled={firstName.trim() === ''}
          loading={update.isPending}
          loadingLabel={copy.saving}
        >
          {copy.save}
        </Button>
      </PrimaryScope>
    </ScrollView>
  );
}

export function Account() {
  const { data: me } = useApi('me.get');
  return me ? <AccountForm me={me} /> : <LoadingScreen />;
}
