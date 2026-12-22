import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppWindow, Building2, Download, Store, Users } from 'lucide-react';
import { EmptyState } from '@/components/admin/EmptyState';
import { KpiCard, KpiRow, KpiSkeletonRow } from '@/components/admin/Kpi';
import { PageHeader } from '@/components/admin/PageHeader';
import { SettingsSection } from '@/components/admin/SettingsSection';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ApplicationSettingsPanel } from '@/components/ApplicationSettingsPanel';
import { useShelluiAccessToken } from '@/hooks/useShelluiAccessToken';
import {
  useShelluiMarketplace,
  useShelluiMarketplaceUrlUnusable,
} from '@/hooks/useShelluiMarketplace';
import { deleteAppStorageBucket } from '@/lib/appStorageApi';
import { confirmAction } from '@/lib/confirmAction';
import {
  fetchMarketplaceCompany,
  MarketplaceApiError,
  searchMarketplaceCatalog,
  setCompanyApp,
  setMembersCanInstall,
  type MarketplaceCatalogApp,
  type MarketplaceCompany,
} from '@/lib/marketplaceApi';
import { useStorageBaseUrl } from '@/lib/storageStatsApi';
import { cn } from '@/lib/utils';

type Result = { ok: boolean; text: string };

/** Inline result shown next to the control that caused it. */
function ActionResult({ result }: { result?: Result }) {
  if (!result) return null;
  return (
    <span
      role="status"
      className={cn('text-xs', result.ok ? 'text-muted-foreground' : 'text-destructive')}
    >
      {result.text}
    </span>
  );
}

function AppRow({ app, action }: { app: MarketplaceCatalogApp; action: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2">
      {app.icon ? (
        <img
          src={app.icon}
          alt=""
          className="size-8 shrink-0 rounded-md border border-border object-cover"
        />
      ) : (
        <AppWindow
          aria-hidden
          className="size-8 shrink-0 p-1.5 text-muted-foreground"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{app.name}</p>
        <p className="truncate text-xs text-muted-foreground">{app.tagline}</p>
      </div>
      {action}
    </li>
  );
}

/** Admin → Marketplace: member installs, stats and the apps every member gets. */
export function MarketplacePage() {
  const { t } = useTranslation();
  const accessToken = useShelluiAccessToken();
  const apiUrl = useShelluiMarketplace();
  const storageBaseUrl = useStorageBaseUrl();
  const marketplaceUrlUnusable = useShelluiMarketplaceUrlUnusable();
  const [company, setCompany] = useState<MarketplaceCompany | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [storageCleanupWarning, setStorageCleanupWarning] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [catalog, setCatalog] = useState<MarketplaceCatalogApp[]>([]);

  const errorText = useCallback(
    (e: unknown) => {
      const key = e instanceof MarketplaceApiError ? e.message : '';
      if (key === 'company_admin_required') return t('marketplaceErrorAdmin');
      if (key === 'company_required') return t('marketplaceErrorCompany');
      return t('marketplaceErrorGeneric');
    },
    [t],
  );

  useEffect(() => {
    if (!apiUrl || !accessToken) return;
    let cancelled = false;
    fetchMarketplaceCompany(apiUrl, accessToken).then(
      (next) => !cancelled && (setCompany(next), setLoadError(null)),
      (e: unknown) => !cancelled && setLoadError(errorText(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [accessToken, apiUrl, errorText]);

  useEffect(() => {
    if (!apiUrl) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchMarketplaceCatalog(apiUrl, query).then(
        (apps) => !cancelled && setCatalog(apps),
        () => !cancelled && setCatalog([]),
      );
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [apiUrl, query]);

  const run = async (
    id: string,
    done: string,
    action: () => Promise<MarketplaceCompany>,
    after?: () => Promise<string | null>,
  ) => {
    setBusy(id);
    try {
      setCompany(await action());
      const warning = after ? await after() : null;
      if (warning) setStorageCleanupWarning(warning);
      else setStorageCleanupWarning(null);
      setResults((prev) => ({
        ...prev,
        [id]: warning ? { ok: false, text: warning } : { ok: true, text: done },
      }));
    } catch (e) {
      setResults((prev) => ({ ...prev, [id]: { ok: false, text: errorText(e) } }));
    } finally {
      setBusy(null);
    }
  };

  const header = (
    <PageHeader
      title={t('marketplaceTitle')}
      service={t('navMarketplaceGroup')}
      description={t('marketplaceDescription')}
    />
  );

  if (!apiUrl || !accessToken) {
    return (
      <div className="w-full space-y-6">
        {header}
        <EmptyState
          icon={Store}
          title={t(
            !apiUrl && marketplaceUrlUnusable
              ? 'marketplaceUrlNotConfigured'
              : 'marketplaceUnavailable',
          )}
        />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="w-full space-y-6">
        {header}
        <Alert variant="destructive">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!company) {
    return (
      <div className="w-full space-y-6">
        {header}
        <KpiSkeletonRow label={t('marketplaceLoading')} />
      </div>
    );
  }

  const companySlugs = new Set(company.companyApps.map((app) => app.slug));
  const toggle = async (app: MarketplaceCatalogApp, installed: boolean) => {
    if (!installed) {
      const confirmed = await confirmAction({
        title: t('marketplaceUninstallConfirmTitle', { name: app.name }),
        description: t('marketplaceUninstallConfirmDescription', { name: app.name }),
        okLabel: t('marketplaceRemove'),
        cancelLabel: t('marketplaceUninstallCancel'),
        danger: true,
      });
      if (!confirmed) return;
    }
    await run(
      `app:${app.slug}`,
      installed ? t('marketplaceAppAdded') : t('marketplaceAppRemoved'),
      () => setCompanyApp(apiUrl, accessToken, app.slug, installed),
      !installed && storageBaseUrl && accessToken
        ? async () => {
            try {
              await deleteAppStorageBucket(storageBaseUrl, accessToken, app.slug);
              return null;
            } catch {
              return t('marketplaceUninstallStorageWarning');
            }
          }
        : undefined,
    );
  };

  return (
    <div className="w-full space-y-8">
      {header}
      {storageCleanupWarning ? (
        <Alert variant="warning">
          <AlertDescription>{storageCleanupWarning}</AlertDescription>
        </Alert>
      ) : null}
      <KpiRow label={t('marketplaceStats')}>
        <KpiCard
          icon={Building2}
          label={t('marketplaceStatCompanyApps')}
          value={String(company.stats.companyApps)}
        />
        <KpiCard
          icon={Users}
          label={t('marketplaceStatMembers')}
          value={String(company.stats.members)}
        />
        <KpiCard
          icon={Download}
          label={t('marketplaceStatUserInstalls')}
          value={String(company.stats.userInstalls)}
        />
        <KpiCard
          icon={Store}
          label={t('marketplaceStatCatalogApps')}
          value={String(company.stats.catalogApps)}
        />
      </KpiRow>

      <SettingsSection
        id="marketplace-members"
        title={t('marketplaceMembersTitle')}
        description={t('marketplaceMembersDescription')}
      >
        <div className="flex flex-wrap items-center gap-3">
          <Switch
            id="marketplace-users-enabled"
            checked={company.usersEnabled}
            disabled={busy !== null}
            onCheckedChange={(checked) =>
              void run(
                'usersEnabled',
                checked ? t('marketplaceMembersOn') : t('marketplaceMembersOff'),
                () => setMembersCanInstall(apiUrl, accessToken, checked),
              )
            }
          />
          <label
            htmlFor="marketplace-users-enabled"
            className="text-sm font-medium"
          >
            {t('marketplaceMembersLabel')}
          </label>
          <ActionResult result={results.usersEnabled} />
        </div>
      </SettingsSection>

      <SettingsSection
        id="marketplace-company-apps"
        title={t('marketplaceCompanyAppsTitle')}
        description={t('marketplaceCompanyAppsDescription')}
      >
        {company.companyApps.length ? (
          <ul className="divide-y divide-border">
            {company.companyApps.map((app) => (
              <AppRow
                key={app.slug}
                app={app}
                action={
                  <span className="flex items-center gap-2">
                    <ActionResult result={results[`app:${app.slug}`]} />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy !== null}
                      onClick={() => void toggle(app, false)}
                    >
                      {t('marketplaceRemove')}
                    </Button>
                  </span>
                }
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t('marketplaceCompanyAppsEmpty')}</p>
        )}
        <div className="mt-4 space-y-2 border-t border-border pt-4">
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('marketplaceSearchPlaceholder')}
            aria-label={t('marketplaceSearchPlaceholder')}
          />
          <ul className="divide-y divide-border">
            {catalog
              .filter((app) => !companySlugs.has(app.slug))
              .map((app) => (
                <AppRow
                  key={app.slug}
                  app={app}
                  action={
                    <span className="flex items-center gap-2">
                      <ActionResult result={results[`app:${app.slug}`]} />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy !== null}
                        onClick={() => void toggle(app, true)}
                      >
                        {t('marketplaceAdd')}
                      </Button>
                    </span>
                  }
                />
              ))}
          </ul>
        </div>
      </SettingsSection>

      {company.companyApps.map((app) => (
        <ApplicationSettingsPanel
          key={app.slug}
          appId={app.slug}
          appName={app.name}
          capabilities={app.capabilities}
        />
      ))}

      {company.topApps.length ? (
        <SettingsSection
          id="marketplace-top-apps"
          title={t('marketplaceTopAppsTitle')}
          description={t('marketplaceTopAppsDescription')}
        >
          <ol className="divide-y divide-border">
            {company.topApps.map((app) => (
              <li
                key={app.slug}
                className="flex justify-between py-2 text-sm"
              >
                <span>{app.name}</span>
                <span className="tabular-nums text-muted-foreground">{app.installs}</span>
              </li>
            ))}
          </ol>
        </SettingsSection>
      ) : null}
    </div>
  );
}
