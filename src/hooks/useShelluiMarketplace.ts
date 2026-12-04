import { useEffect, useState } from 'react';
import type { Settings } from '@shellui/sdk';
import { readDevServiceUrlFromEnv } from '@/lib/devServiceUrl';
import { normalizeServiceOrigin } from '@/lib/emailServiceUrl';
import { addParentSettingsListener } from '@/lib/parentSettingsListener';
import { getTrustedShellSettings } from '@/lib/trustedShellSettings';

type MarketplaceSettings = Settings & { marketplace?: { apiUrl?: string } | null };

function rawMarketplaceApiUrl(settings: Settings | null | undefined): string | null {
  const raw = (settings as MarketplaceSettings | null | undefined)?.marketplace?.apiUrl;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

function readMarketplaceApiUrl(settings: Settings | null | undefined): string | null {
  return (
    normalizeServiceOrigin(rawMarketplaceApiUrl(settings)) ??
    readDevServiceUrlFromEnv(import.meta.env.VITE_MARKETPLACE_API_URL)
  );
}

/** The shell sent a marketplace URL that is not absolute http(s), and dev has no fallback. */
export function isUnusableMarketplaceUrl(settings: Settings | null | undefined): boolean {
  const raw = rawMarketplaceApiUrl(settings);
  if (!raw || normalizeServiceOrigin(raw)) return false;
  return readDevServiceUrlFromEnv(import.meta.env.VITE_MARKETPLACE_API_URL) === null;
}

export function useShelluiMarketplaceUrlUnusable(): boolean {
  const [unusable, setUnusable] = useState(() =>
    isUnusableMarketplaceUrl(getTrustedShellSettings()),
  );

  useEffect(
    () =>
      addParentSettingsListener((message: { payload?: unknown }) => {
        const settings = (message.payload as { settings?: Settings } | undefined)?.settings;
        if (settings) setUnusable(isUnusableMarketplaceUrl(settings));
      }),
    [],
  );

  return unusable;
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
