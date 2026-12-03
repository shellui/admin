import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { SettingsSection } from '@/components/admin/SettingsSection';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { fetchCompany, patchCompany } from '@/lib/companiesApi';
import { getCompanyIdFromJwt, getIsCompanyOwnerFromJwt, getIsStaffFromJwt } from '@/lib/jwtCompany';
import { askShelluiConfirm } from '@/lib/shelluiConfirm';

type Props = {
  accessToken: string | null;
};

export function CompanyMcpEnabledSection({ accessToken }: Props) {
  const { t } = useTranslation();
  const companyId = accessToken ? getCompanyIdFromJwt(accessToken) : null;
  const canEdit = Boolean(
    accessToken && (getIsCompanyOwnerFromJwt(accessToken) || getIsStaffFromJwt(accessToken)),
  );
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken || companyId == null) {
      setEnabled(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const row = await fetchCompany(accessToken, companyId);
      setEnabled(row.mcp_enabled);
    } catch (e) {
      setEnabled(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [accessToken, companyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = useCallback(async () => {
    if (!accessToken || companyId == null || enabled == null || !canEdit || saving) return;
    const next = !enabled;
    if (!next) {
      const confirmed = await askShelluiConfirm({
        title: t('aiMcpPolicyConfirmOffTitle'),
        description: t('aiMcpPolicyConfirmOffDescription'),
        okLabel: t('aiMcpPolicyConfirmOffOk'),
        cancelLabel: t('aiMcpPolicyConfirmOffCancel'),
      });
      if (!confirmed) return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await patchCompany(accessToken, companyId, { mcp_enabled: next });
      setEnabled(updated.mcp_enabled);
      if (updated.mcp_enabled !== next) {
        setError(t('aiMcpPolicySaveRejected'));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [accessToken, canEdit, companyId, enabled, saving, t]);

  if (!accessToken || companyId == null) return null;

  return (
    <SettingsSection
      id="company-mcp-enabled"
      title={t('aiMcpPolicyTitle')}
      description={t('aiMcpPolicyDescription')}
      busy={loading || saving}
    >
      {loading && enabled == null ? (
        <div className="space-y-2">
          <span className="sr-only">{t('aiMcpPolicyLoading')}</span>
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3 w-72" />
        </div>
      ) : (
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium">{t('aiMcpPolicyToggle')}</p>
            {enabled === false ? (
              <p className="text-xs text-muted-foreground">{t('aiMcpPolicyDisabledNote')}</p>
            ) : null}
            {!canEdit ? (
              <p className="text-xs text-muted-foreground">{t('aiMcpPolicyMembersHint')}</p>
            ) : null}
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </div>
          <Switch
            id="company-mcp-enabled"
            checked={enabled !== false}
            disabled={saving || !canEdit || enabled == null}
            aria-label={t('aiMcpPolicyToggle')}
            onCheckedChange={() => void toggle()}
          />
        </div>
      )}
      {saving ? (
        <p
          className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"
          role="status"
        >
          <Loader2
            className="size-3.5 animate-spin motion-reduce:animate-none"
            aria-hidden
          />
          {t('aiMcpPolicySaving')}
        </p>
      ) : null}
    </SettingsSection>
  );
}
