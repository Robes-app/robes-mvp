'use client';

import { UNRECORDED } from '@robes/analytics';
import { useApi } from '@robes/api-client/react';
import { twin, you } from '@robes/copy';
import { DrillList, DrillRow, DrillRowContent, drillRowClass } from '@robes/ui';
import { useState } from 'react';
import { DrillLink } from '@/components/settings/settings-chrome';
import { unseenCount, useNotifications } from '@/components/shell/bell';
import { SignOutButton } from '@/components/sign-out-button';
import { DeleteAccount } from './delete-account';
import { HomeSheet, type HomeSheetKind, homeValues } from './home-sheets';

// Account (Felix SettingsView): one drill card holding every row the tab had before (Annie, 7 Nov)
// — the pages behind them keep their routes — then Sign out, the outline button 24px under it.
// Notifications carries "2 new" while anything waits behind the bell. Native twin:
// mobile/src/features/you/YouMenu.tsx Account.
export function AccountTab({ name, email }: { name: string; email: string }) {
  const waiting = unseenCount(useNotifications().data);
  const me = useApi('me.get').data;
  const home = homeValues(me);
  const [sheet, setSheet] = useState<HomeSheetKind | null>(null);
  return (
    <div className="flex flex-col gap-6">
      <DrillList label={twin.tabs.account}>
        <DrillLink
          href="/you/account"
          label={you.rows.details}
          value={name || twin.dnaPage.notYet}
          muted={!name}
        />
        {/* Her country and default location open drawers. Native twin: features/you/YouMenu.tsx. */}
        <DrillRow
          label={you.account.country}
          {...(home.country ? { value: home.country, muted: !me?.country } : {})}
          onClick={() => setSheet('country')}
        />
        <DrillRow
          label={you.account.homeCity}
          {...(home.location ? { value: home.location, muted: !me?.homeCity } : {})}
          onClick={() => setSheet('location')}
        />
        {/* Her email never shows in a screen recording. Native twin: features/you/YouMenu.tsx. */}
        <div className={`${drillRowClass} ${UNRECORDED}`}>
          <DrillRowContent label={you.account.email} value={email} trailing={null} />
        </div>
        <DrillLink
          href="/you/notifications"
          label={you.rows.notifications}
          {...(waiting ? { value: you.rows.newAlerts(waiting) } : {})}
        />
        <DrillLink href="/you/receipts" label={you.rows.receipts} />
        <DrillLink href="/you/privacy" label={you.rows.privacy} />
        <DrillLink href="/legal/privacy" external label={you.legal.privacyNotice} />
        <DrillLink href="/legal/terms" external label={you.legal.terms} />
        <DrillLink href={`mailto:${you.helpEmail}`} label={you.rows.help} value={you.helpEmail} />
        <DeleteAccount />
      </DrillList>
      <SignOutButton />
      {me ? <HomeSheet me={me} kind={sheet} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}
