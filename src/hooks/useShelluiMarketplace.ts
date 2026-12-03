import { useEffect, useState } from 'react';
import type { Settings } from '@shellui/sdk';
import { readDevServiceUrlFromEnv } from '@/lib/devServiceUrl';
import { normalizeServiceOrigin } from '@/lib/emailServiceUrl';
import { addParentSettingsListener } from '@/lib/parentSettingsListener';
import { getTrustedShellSettings } from '@/lib/trustedShellSettings';

function readMarketplaceApiUrl(settings: Settings | null | undefined): string | null {
  const fromShell = (settings as (Settings & { marketplace?: { apiUrl?: string } | null }) | null)
    ?.marketplace;
  return (
    normalizeServiceOrigin(fromShell?.apiUrl) ??
    readDevServiceUrlFromEnv(import.meta.env.VITE_MARKETPLACE_API_URL)
  );
}

/**
 * marketplace-service base URL when the host shell turned Shellui Marketplace on
 * (`marketplace` in shellui.config.json). `null` hides Admin → Marketplace.
 */
export function useShelluiMarketplace(): string | null {
  const [apiUrl, setApiUrl] = useState<string | null>(() =>
    readMarketplaceApiUrl(getTrustedShellSettings()),
  );

  useEffect(
    () =>
      addParentSettingsListener((message: { payload?: unknown }) => {
        const settings = (message.payload as { settings?: Settings } | undefined)?.settings;
        if (settings) setApiUrl(readMarketplaceApiUrl(settings));
      }),
    [],
  );

  return apiUrl;
}
