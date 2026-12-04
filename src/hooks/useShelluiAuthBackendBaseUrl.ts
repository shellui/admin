import { useEffect, useState } from 'react';
import type { Settings } from '@shellui/sdk';
import { readExplicitAuthBackendBaseUrl, resolveAuthBackendBaseUrl } from '@/lib/backendUrl';
import { normalizeServiceOrigin } from '@/lib/emailServiceUrl';
import { addParentSettingsListener } from '@/lib/parentSettingsListener';

/**
 * Identity URL for this frame (`settings.authBackendBaseUrl`).
 * Updates when the shell pushes settings. A missing value uses the dev default
 * and is null in a production build.
 */
export function useShelluiAuthBackendBaseUrl(): string | null {
  const [explicit, setExplicit] = useState<string | null>(readExplicitAuthBackendBaseUrl);

  useEffect(() => {
    const apply = (message: { payload?: unknown }) => {
      const settings = (message.payload as { settings?: Settings } | undefined)?.settings;
      if (!settings) return;
      const next = normalizeServiceOrigin(settings.authBackendBaseUrl ?? undefined);
      if (next) setExplicit(next);
    };

    const off = addParentSettingsListener(apply);
    return () => {
      off();
    };
  }, []);

  return resolveAuthBackendBaseUrl(explicit);
}
