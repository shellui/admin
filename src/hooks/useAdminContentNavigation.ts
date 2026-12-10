import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import type { SettingsAdministrationNavigationItem } from '@shellui/sdk';
import { adminShellUiConfig } from '@/admin.shellui.config';
import type { AdminNavigationItem, AdminNavigationGroup } from '@/admin.shellui.config';
import { useShelluiAdministration } from '@/hooks/useShelluiAdministration';
import { useShelluiAuthBackendBaseUrl } from '@/hooks/useShelluiAuthBackendBaseUrl';
import { useShelluiDeveloperMode } from '@/hooks/useShelluiDeveloperMode';
import { useShelluiIsStaff } from '@/hooks/useShelluiIsStaff';
import { useShelluiHosting, isHostingAdminEnabled } from '@/hooks/useShelluiHosting';
import { useShelluiMarketplace } from '@/hooks/useShelluiMarketplace';
import { useShelluiStorage } from '@/hooks/useShelluiStorage';
import { useShelluiAiService } from '@/hooks/useShelluiAiService';
import { useShelluiEmail } from '@/hooks/useShelluiEmail';
import { isAiAdminEnabled, isAiAdminSectionVisible } from '@/lib/aiServiceUrl';
import { isEmailAdminEnabled } from '@/lib/emailServiceUrl';
import { contentFrameAuthRulesFromEmbeds, setContentFrameAuthRules } from '@/lib/contentFrameAuth';
import { resolveAdminAppUrl } from '@/lib/resolveAdminAppUrl';
import { isShellOriginAppUrl } from '@/lib/shellOriginApp';
import {
  type AdminContentNavItem,
  buildAdminHashContentUrl,
  findMatchingNavItem,
  getBaseUrlWithoutHash,
  getNavPathPrefix,
  getNavSubPath,
} from '@/lib/contentNavUtils';

export type AdminEmbedNavItem = AdminContentNavItem & {
  /** Absolute URL loaded in the chrome ContentView iframe. */
  embedUrl: string;
  ignoreMessages?: boolean;
  /**
   * When true, chrome may include `accessToken` in settings posted to this iframe.
   * Files and Swagger set this. Custom apps set it only when the host does.
   */
  safeForAuthToken?: boolean;
};

type AdministrationNavItem = SettingsAdministrationNavigationItem & {
  safeForAuthToken?: boolean;
};

/** Opt-in from the host, or a page served by the shell origin itself. */
function administrationAllowsAuthToken(item: AdministrationNavItem, embedUrl: string): boolean {
  return item.safeForAuthToken === true || isShellOriginAppUrl(embedUrl);
}

export type AdminContentFrame =
  | {
      kind: 'admin-hash';
      /** Full hash URL for the current chrome route (e.g. origin/#/users). */
      targetUrl: string;
      /** Stable ContentView nav item — one iframe for all in-app hash pages. */
      navItem: AdminEmbedNavItem;
    }
  | {
      kind: 'external';
      /** Stable nav item from embedItems (same reference across subpath changes). */
      currentItem: AdminEmbedNavItem;
      /** Base embed URL only — never includes subpath (avoids iframe remount). */
      baseUrl: string;
      /** Full URL including subpath — used once for deep-link initial load. */
      targetUrl: string;
      pathPrefix: string;
    }
  | { kind: 'none' };

function flattenBuiltInItems(
  navigation: (AdminNavigationItem | AdminNavigationGroup)[],
  includeDevModeItems: boolean,
): AdminNavigationItem[] {
  const out: AdminNavigationItem[] = [];
  for (const entry of navigation) {
    if ('title' in entry && 'items' in entry) {
      for (const item of entry.items) {
        if (item.requiresDevMode && !includeDevModeItems) continue;
        out.push(item);
      }
      continue;
    }
    if (entry.requiresDevMode && !includeDevModeItems) continue;
    out.push(entry);
  }
  return out;
}

function adminOriginBase(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname.replace(/\/+$/, '') || ''}`;
}

/** Built-in admin pages are same-origin hash content; custom apps (e.g. :4001) are external. */
function isSameOriginAdminEmbed(embedUrl: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const base = getBaseUrlWithoutHash(embedUrl) || embedUrl;
    return new URL(base, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Resolves the current admin hash location to a ContentView frame.
 * Same-origin hash pages share one iframe (soft hash updates); external embeds remount per item.
 */
export function useAdminContentNavigation(): AdminContentFrame {
  const location = useLocation();
  const isDeveloperMode = useShelluiDeveloperMode();
  const isStaff = useShelluiIsStaff();
  const administration = useShelluiAdministration();
  const storage = useShelluiStorage();
  const hosting = useShelluiHosting();
  const marketplaceUrl = useShelluiMarketplace();
  const aiService = useShelluiAiService();
  const emailSettings = useShelluiEmail();
  const authBackendBaseUrl = useShelluiAuthBackendBaseUrl();

  const embedItems = useMemo(() => {
    const items: AdminEmbedNavItem[] = [];
    const origin = adminOriginBase();

    for (const item of flattenBuiltInItems(adminShellUiConfig.navigation ?? [], isDeveloperMode)) {
      const path = item.path.replace(/^\/+/, '');
      if (path === 'swagger' || path === 'redoc') {
        if (!authBackendBaseUrl) continue;
        const docsUrl =
          path === 'swagger'
            ? `${authBackendBaseUrl}/api/docs/`
            : `${authBackendBaseUrl}/api/docs/redoc/`;
        items.push({
          label: typeof item.label === 'string' ? item.label : item.label.en,
          path,
          url: docsUrl,
          embedUrl: docsUrl,
          ignoreMessages: true,
          // Swagger Try it out reads settings.accessToken. ReDoc only needs appearance.
          safeForAuthToken: path === 'swagger',
          useHashRouter: false,
        });
        continue;
      }
      const hashUrl = buildAdminHashContentUrl(origin, path, '', '');
      items.push({
        label: typeof item.label === 'string' ? item.label : item.label.en,
        path,
        url: hashUrl,
        embedUrl: hashUrl,
        useHashRouter: true,
      });
    }

    for (const item of (administration?.navigation ?? []) as AdministrationNavItem[]) {
      if (item.requiresStaff && !isStaff) continue;
      if (item.openIn === 'external') continue;
      const path = `app/${item.path.replace(/^\/+/, '')}`;
      const embedUrl = resolveAdminAppUrl(item.url, authBackendBaseUrl);
      if (!embedUrl) continue;
      // Custom admin apps are typically hash-router SPAs (e.g. playground on :4001).
      const hashRouter = embedUrl.includes('#');
      items.push({
        label: item.label,
        path,
        url: hashRouter ? embedUrl : `${embedUrl.replace(/\/+$/, '')}/#/`,
        embedUrl,
        useHashRouter: true,
        safeForAuthToken: administrationAllowsAuthToken(item, embedUrl),
      });
    }

    const storageUrl = storage?.url?.trim().replace(/\/+$/, '') || null;
    const filesUrl = storage?.filesUrl?.trim() || null;
    if (storageUrl) {
      if (filesUrl) {
        items.push({
          label: 'Files',
          path: 'storage',
          url: filesUrl,
          embedUrl: filesUrl,
          useHashRouter: false,
          // The files explorer calls storage-service with this bearer token.
          safeForAuthToken: true,
        });
      }
      const storageWebhooksHash = buildAdminHashContentUrl(origin, 'storage/webhooks', '', '');
      items.push({
        label: 'Email and webhooks',
        path: 'storage/webhooks',
        url: storageWebhooksHash,
        embedUrl: storageWebhooksHash,
        useHashRouter: true,
      });
      const storageEventsHash = buildAdminHashContentUrl(origin, 'storage/events', '', '');
      items.push({
        label: 'Log events',
        path: 'storage/events',
        url: storageEventsHash,
        embedUrl: storageEventsHash,
        useHashRouter: true,
      });
      const statsHash = buildAdminHashContentUrl(origin, 'storage/statistics', '', '');
      items.push({
        label: 'Statistics',
        path: 'storage/statistics',
        url: statsHash,
        embedUrl: statsHash,
        useHashRouter: true,
      });
      if (isDeveloperMode) {
        const swaggerUrl = `${storageUrl}/api/docs/`;
        const redocUrl = `${storageUrl}/api/docs/redoc/`;
        items.push(
          {
            label: 'Swagger',
            path: 'storage/swagger',
            url: swaggerUrl,
            embedUrl: swaggerUrl,
            ignoreMessages: true,
            safeForAuthToken: true,
            useHashRouter: false,
          },
          {
            label: 'ReDoc',
            path: 'storage/redoc',
            url: redocUrl,
            embedUrl: redocUrl,
            ignoreMessages: true,
            useHashRouter: false,
          },
        );
      }
    }

    const hostingUrl = isHostingAdminEnabled(hosting)
      ? hosting?.url?.trim().replace(/\/+$/, '') || null
      : null;
    if (hostingUrl) {
      const appsHash = buildAdminHashContentUrl(origin, 'hosting', '', '');
      items.push({
        label: 'Apps',
        path: 'hosting',
        url: appsHash,
        embedUrl: appsHash,
        useHashRouter: true,
      });
      const hostingWebhooksHash = buildAdminHashContentUrl(origin, 'hosting/webhooks', '', '');
      items.push({
        label: 'Email and webhooks',
        path: 'hosting/webhooks',
        url: hostingWebhooksHash,
        embedUrl: hostingWebhooksHash,
        useHashRouter: true,
      });
      const appDetailHash = buildAdminHashContentUrl(origin, 'hosting/apps', '', '');
      items.push({
        label: 'App detail',
        path: 'hosting/apps',
        url: appDetailHash,
        embedUrl: appDetailHash,
        useHashRouter: true,
      });
      const hostingEventsHash = buildAdminHashContentUrl(origin, 'hosting/events', '', '');
      items.push({
        label: 'Log events',
        path: 'hosting/events',
        url: hostingEventsHash,
        embedUrl: hostingEventsHash,
        useHashRouter: true,
      });
      const statsHash = buildAdminHashContentUrl(origin, 'hosting/statistics', '', '');
      items.push({
        label: 'Statistics',
        path: 'hosting/statistics',
        url: statsHash,
        embedUrl: statsHash,
        useHashRouter: true,
      });
      if (isDeveloperMode) {
        const swaggerUrl = `${hostingUrl}/api/docs/`;
        const redocUrl = `${hostingUrl}/api/docs/redoc/`;
        items.push(
          {
            label: 'Swagger',
            path: 'hosting/swagger',
            url: swaggerUrl,
            embedUrl: swaggerUrl,
            ignoreMessages: true,
            safeForAuthToken: true,
            useHashRouter: false,
          },
          {
            label: 'ReDoc',
            path: 'hosting/redoc',
            url: redocUrl,
            embedUrl: redocUrl,
            ignoreMessages: true,
            useHashRouter: false,
          },
        );
      }
    }

    if (marketplaceUrl) {
      const marketplaceHash = buildAdminHashContentUrl(origin, 'marketplace', '', '');
      items.push({
        label: 'Marketplace',
        path: 'marketplace',
        url: marketplaceHash,
        embedUrl: marketplaceHash,
        useHashRouter: true,
      });
      if (isDeveloperMode) {
        const swaggerUrl = `${marketplaceUrl}/api/docs/`;
        const redocUrl = `${marketplaceUrl}/api/docs/redoc/`;
        items.push(
          {
            label: 'Swagger',
            path: 'marketplace/swagger',
            url: swaggerUrl,
            embedUrl: swaggerUrl,
            ignoreMessages: true,
            safeForAuthToken: true,
            useHashRouter: false,
          },
          {
            label: 'ReDoc',
            path: 'marketplace/redoc',
            url: redocUrl,
            embedUrl: redocUrl,
            ignoreMessages: true,
            useHashRouter: false,
          },
        );
      }
    }

    const aiUrl = isAiAdminEnabled(aiService)
      ? aiService?.url?.trim().replace(/\/+$/, '') || null
      : null;
    if (isAiAdminSectionVisible(aiService)) {
      const statusHash = buildAdminHashContentUrl(origin, 'ai', '', '');
      items.push({
        label: 'Status',
        path: 'ai',
        url: statusHash,
        embedUrl: statusHash,
        useHashRouter: true,
      });
      if (aiUrl) {
        const agentsHash = buildAdminHashContentUrl(origin, 'agents', '', '');
        items.push({
          label: 'Agents',
          path: 'agents',
          url: agentsHash,
          embedUrl: agentsHash,
          useHashRouter: true,
        });
        if (isDeveloperMode) {
          const swaggerUrl = `${aiUrl}/api/docs/`;
          const redocUrl = `${aiUrl}/api/docs/redoc/`;
          items.push(
            {
              label: 'Swagger',
              path: 'ai/swagger',
              url: swaggerUrl,
              embedUrl: swaggerUrl,
              ignoreMessages: true,
              safeForAuthToken: true,
              useHashRouter: false,
            },
            {
              label: 'ReDoc',
              path: 'ai/redoc',
              url: redocUrl,
              embedUrl: redocUrl,
              ignoreMessages: true,
              useHashRouter: false,
            },
          );
        }
      }
    }

    const emailUrl = isEmailAdminEnabled(emailSettings)
      ? emailSettings?.url?.trim().replace(/\/+$/, '') || null
      : null;
    if (emailUrl && isDeveloperMode) {
      const swaggerUrl = `${emailUrl}/api/docs/`;
      const redocUrl = `${emailUrl}/api/docs/redoc/`;
      items.push(
        {
          label: 'Swagger',
          path: 'email/swagger',
          url: swaggerUrl,
          embedUrl: swaggerUrl,
          ignoreMessages: true,
          safeForAuthToken: true,
          useHashRouter: false,
        },
        {
          label: 'ReDoc',
          path: 'email/redoc',
          url: redocUrl,
          embedUrl: redocUrl,
          ignoreMessages: true,
          useHashRouter: false,
        },
      );
    }

    setContentFrameAuthRules(contentFrameAuthRulesFromEmbeds(items));
    return items;
  }, [
    administration?.navigation,
    aiService,
    authBackendBaseUrl,
    emailSettings,
    hosting?.showInAdmin,
    hosting?.url,
    isDeveloperMode,
    isStaff,
    marketplaceUrl,
    storage?.filesUrl,
    storage?.url,
  ]);

  const stableHashNavItem = useMemo<AdminEmbedNavItem>(() => {
    const origin = adminOriginBase();
    const rootUrl = buildAdminHashContentUrl(origin, '', '', '');
    return {
      label: 'Admin',
      path: '',
      url: `${getBaseUrlWithoutHash(rootUrl).replace(/\/+$/, '')}/#/`,
      embedUrl: rootUrl,
      useHashRouter: true,
    };
  }, []);

  return useMemo(() => {
    const pathname = location.pathname.replace(/\/+$/, '') || '/';
    const search = location.search || '';
    const matched = findMatchingNavItem(pathname, embedItems);

    if (!matched) {
      return { kind: 'none' };
    }

    const subPath = getNavSubPath(pathname, matched);
    const pathPrefix = getNavPathPrefix(matched).replace(/^\//, '');

    // Same-origin built-in pages share one admin-hash ContentView.
    // External apps (playground, files, docs) — even hash-router ones — stay on kind:external.
    if (matched.useHashRouter && isSameOriginAdminEmbed(matched.embedUrl)) {
      const origin = adminOriginBase();
      const targetUrl = buildAdminHashContentUrl(origin, matched.path, subPath, search);
      return {
        kind: 'admin-hash',
        targetUrl,
        navItem: stableHashNavItem,
      };
    }

    let targetUrl = matched.embedUrl;
    if (matched.useHashRouter) {
      const base = getBaseUrlWithoutHash(matched.url || matched.embedUrl).replace(/\/+$/, '');
      const hashPath = subPath ? `/${subPath}` : '/';
      targetUrl = `${base}/#${hashPath}${search}`;
    } else if (subPath && !matched.ignoreMessages) {
      const base = matched.embedUrl.endsWith('/') ? matched.embedUrl : `${matched.embedUrl}/`;
      targetUrl = `${base}${subPath}${search}`;
    } else if (search && !matched.ignoreMessages) {
      const join = matched.embedUrl.includes('?') ? '&' : '?';
      targetUrl = `${matched.embedUrl}${search.replace(/^\?/, join)}`;
    }

    return {
      kind: 'external',
      currentItem: matched,
      baseUrl: matched.embedUrl,
      targetUrl,
      pathPrefix: matched.path === '' || matched.path === '/' ? '' : pathPrefix,
    };
  }, [embedItems, location.pathname, location.search, stableHashNavItem]);
}
