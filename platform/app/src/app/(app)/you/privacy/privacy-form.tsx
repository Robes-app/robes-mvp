'use client';

import { queryKeys } from '@robes/api-client/react';
import type { UpdateConsentsInput } from '@robes/contracts';
import { consent as copy } from '@robes/copy';
import { ErrorText } from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';
import { SettingsGroup, SettingsToggleRow } from '@/components/settings/settings-chrome';

type Change = UpdateConsentsInput['consents'];

export function PrivacyForm() {
  const { consents, updateConsents } = useAnalytics();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  // Shown immediately while saving; the server's answer replaces it.
  const [draft, setDraft] = useState<Change | null>(null);
  const shown = { ...consents, ...draft };
  const analytics = shown.analytics === true;

  async function save(change: Change) {
    setDraft(change);
    setStatus('saving');
    const ok = await updateConsents(change);
    // The photo doors read her yes to Google Gemini from the API's own query (ai-consent.tsx).
    if (ok) void queryClient.invalidateQueries({ queryKey: queryKeys.call('me.consents.get') });
    setDraft(null);
    setStatus(ok ? 'saved' : 'failed');
  }

  return (
    <div className="flex flex-col gap-3">
      <SettingsGroup>
        <SettingsToggleRow
          label={copy.analyticsLabel}
          sub={copy.analyticsHint}
          checked={analytics}
          disabled={status === 'saving'}
          onChange={(on) => save({ analytics: on })}
        />
        <SettingsToggleRow
          label={copy.replayLabel}
          sub={copy.replayHint}
          checked={analytics && shown.recordings === true}
          disabled={status === 'saving' || !analytics}
          onChange={(on) => save({ recordings: on })}
        />
        {/* Its own yes, whatever usage counts say. Native twin: features/you/Privacy.tsx. */}
        <SettingsToggleRow
          label={copy.sharingLabel}
          sub={copy.sharingHint}
          checked={shown.look_sharing === true}
          disabled={status === 'saving'}
          onChange={(on) => save({ look_sharing: on })}
        />
        {/* Her yes to Google Gemini reading her photos, receipts and sizes (App Store 5.1.2(i)):
            asked before her first photo, withdrawn here. Native twin: features/you/Privacy.tsx. */}
        <SettingsToggleRow
          label={copy.aiLabel}
          sub={copy.aiHint}
          checked={shown.ai_processing === true}
          disabled={status === 'saving'}
          onChange={(on) => save({ ai_processing: on })}
        />
      </SettingsGroup>
      <p role="status" className="min-h-5 text-sm text-ink-muted">
        {status === 'saving' ? copy.saving : status === 'saved' ? copy.saved : ''}
      </p>
      {status === 'failed' ? <ErrorText>{copy.failed}</ErrorText> : null}
    </div>
  );
}
