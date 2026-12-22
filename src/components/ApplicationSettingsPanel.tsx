import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { SettingsSection, SettingRow } from '@/components/admin/SettingsSection';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useShelluiAccessToken } from '@/hooks/useShelluiAccessToken';
import {
  appStorageUsageTotal,
  appUsesStorage,
  clearAppStorage,
  fetchAppStorageUsage,
  type AppStorageClearScope,
  type AppStorageUsage,
} from '@/lib/appStorageApi';
import { confirmAction } from '@/lib/confirmAction';
import { getIsCompanyOwnerFromJwt, getIsStaffFromJwt } from '@/lib/jwtCompany';
import { formatBytes } from '@/lib/storageMetricsApi';
import { useStorageBaseUrl } from '@/lib/storageStatsApi';

type Props = {
  appId: string;
  appName: string;
  capabilities?: unknown;
};

function canManageCompanyStorage(accessToken: string | null): boolean {
  return Boolean(
    accessToken && (getIsCompanyOwnerFromJwt(accessToken) || getIsStaffFromJwt(accessToken)),
  );
}

/** Per-app storage usage and Clear app data, shown when the app stores data. */
export function ApplicationSettingsPanel({ appId, appName, capabilities }: Props) {
  const { t } = useTranslation();
  const accessToken = useShelluiAccessToken();
  const storageBaseUrl = useStorageBaseUrl();
  const canManage = canManageCompanyStorage(accessToken);
  const [usage, setUsage] = useState<AppStorageUsage | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [scope, setScope] = useState<AppStorageClearScope>('me');
  const [result, setResult] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken || !storageBaseUrl || !appId) {
      setUsage(null);
      setUsageError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setUsageError(null);
    try {
      setUsage(await fetchAppStorageUsage(storageBaseUrl, accessToken, appId));
    } catch (e) {
      setUsage(null);
      setUsageError(e instanceof Error ? e.message : t('appStorageUsageError'));
    } finally {
      setLoading(false);
    }
  }, [accessToken, appId, storageBaseUrl, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const declared = appUsesStorage(capabilities);
  const used = appStorageUsageTotal(usage) > 0;
  if (!storageBaseUrl) return null;
  if (!declared && !used && !usageError) return null;

  const clear = async () => {
    if (!accessToken || !storageBaseUrl || clearing) return;
    const chosen: AppStorageClearScope = canManage ? scope : 'me';
    const confirmed = await confirmAction({
      title: t('appStorageClearConfirmTitle', { name: appName }),
      description: t(`appStorageClearConfirm_${chosen}`),
      okLabel: t('appStorageClear'),
      cancelLabel: t('appStorageClearCancel'),
      danger: true,
    });
    if (!confirmed) return;
    setClearing(true);
    setActionError(null);
    setResult(null);
    try {
      await clearAppStorage(storageBaseUrl, accessToken, appId, chosen);
      setResult(t('appStorageCleared'));
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : t('appStorageClearError'));
    } finally {
      setClearing(false);
    }
  };

  return (
    <SettingsSection
      id={`app-storage-${appId.replace(/\//g, '-')}`}
      title={t('appStorageTitle')}
      description={t('appStorageDescription', { name: appName })}
    >
      {loading ? (
        <p className="text-sm text-muted-foreground">{t('appStorageUsageLoading')}</p>
      ) : null}
      {usageError ? <p className="text-sm text-destructive">{usageError}</p> : null}
      {usage && !loading ? (
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">{t('appStorageUsageYou')}</dt>
            <dd className="font-mono tabular-nums">{formatBytes(usage.user_bytes)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t('appStorageUsageCompany')}</dt>
            <dd className="font-mono tabular-nums">{formatBytes(usage.company_bytes)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t('appStorageUsageTotal')}</dt>
            <dd className="font-mono tabular-nums">{formatBytes(usage.total_bytes)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t('appStorageUsageLimit')}</dt>
            <dd className="font-mono tabular-nums">{formatBytes(usage.limit_bytes)}</dd>
          </div>
        </dl>
      ) : null}

      {canManage ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t('appStorageClearScope')}</legend>
          <RadioGroup
            value={scope}
            onValueChange={(value) => setScope(value as AppStorageClearScope)}
            aria-label={t('appStorageClearScope')}
          >
            <div className="flex items-center gap-2">
              <RadioGroupItem
                value="me"
                id={`${appId}-scope-me`}
              />
              <Label htmlFor={`${appId}-scope-me`}>{t('appStorageClearScopeMe')}</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem
                value="company"
                id={`${appId}-scope-company`}
              />
              <Label htmlFor={`${appId}-scope-company`}>{t('appStorageClearScopeCompany')}</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem
                value="all"
                id={`${appId}-scope-all`}
              />
              <Label htmlFor={`${appId}-scope-all`}>{t('appStorageClearScopeAll')}</Label>
            </div>
          </RadioGroup>
        </fieldset>
      ) : (
        <p className="text-sm text-muted-foreground">{t('appStorageClearMemberHint')}</p>
      )}

      <SettingRow
        title={t('appStorageClear')}
        description={t('appStorageClearHint')}
        control={
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={!accessToken || clearing || loading}
            onClick={() => void clear()}
          >
            {clearing ? (
              <Loader2
                aria-hidden
                className="mr-1.5 size-3.5 animate-spin motion-reduce:animate-none"
              />
            ) : null}
            {t('appStorageClear')}
          </Button>
        }
      />
      {result ? (
        <p
          role="status"
          className="text-xs text-muted-foreground"
        >
          {result}
        </p>
      ) : null}
      {actionError ? (
        <p
          role="status"
          className="text-xs text-destructive"
        >
          {actionError}
        </p>
      ) : null}
    </SettingsSection>
  );
}
