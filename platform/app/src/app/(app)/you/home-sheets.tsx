'use client';

import { queryKeys, useApiMutation } from '@robes/api-client/react';
import type { Me } from '@robes/contracts';
import { errors, twin, ui, you } from '@robes/copy';
import { COUNTRIES } from '@robes/core/country';
import { ErrorText, Field, Sheet } from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useEffect, useState } from 'react';
import { Option } from '@/components/settings/option';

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
// Native twin: mobile/src/features/you/HomeSheets.tsx.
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
        onOpenChange={(open) => (open ? null : onClose())}
        title={copy.country}
        description={copy.countryHint}
        closeLabel={ui.done}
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
    <div className="flex flex-col gap-4 pb-2">
      <div role="radiogroup" aria-label={copy.country} className="flex flex-col gap-2">
        {COUNTRIES.map((c) => (
          <Option
            key={c}
            name={copy.countries[c] ?? c}
            desc=""
            on={me.country === c}
            onClick={() => {
              if (c !== me.country) save.mutate({ input: { country: c } });
            }}
          />
        ))}
      </div>
      {save.isError ? <ErrorText>{errors.internal}</ErrorText> : null}
    </div>
  );
}

// Her words are saved as the drawer closes (Done, Escape, Enter); a failed save keeps it open on
// the error.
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
  const submit = (event: FormEvent) => {
    event.preventDefault();
    close();
  };
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => (next ? null : close())}
      title={copy.homeCity}
      description={copy.homeCityHint}
      closeLabel={ui.done}
    >
      <form onSubmit={submit} className="flex flex-col gap-4 pb-2">
        <Field
          label={copy.homeCity}
          labelHidden
          name="homeCity"
          autoComplete="address-level2"
          maxLength={120}
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
        {save.isError ? <ErrorText>{errors.internal}</ErrorText> : null}
      </form>
    </Sheet>
  );
}
