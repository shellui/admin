import { requireAbsoluteServiceUrl } from '@/lib/serviceAuthFetch';
import { bearerFetch } from './shellAccessToken';

/** A catalog app as marketplace-service lists it. */
export type MarketplaceCatalogApp = {
  slug: string;
  name: string;
  tagline: string;
  icon: string;
  installCount: number;
  capabilities?: string[];
};

export type MarketplaceCompany = {
  usersEnabled: boolean;
  companyApps: MarketplaceCatalogApp[];
  stats: { companyApps: number; members: number; userInstalls: number; catalogApps: number };
  topApps: { slug: string; name: string; installs: number }[];
};

/** The service answers with a key such as `company_admin_required`. */
export class MarketplaceApiError extends Error {}

async function call<T>(url: string, token: string, init: RequestInit = {}): Promise<T> {
  const absolute = requireAbsoluteServiceUrl(url);
  const res = await bearerFetch(
    absolute,
    {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    },
    token,
  );
  const body = (await res.json().catch(() => null)) as { detail?: unknown } | null;
  if (!res.ok) {
    throw new MarketplaceApiError(
      typeof body?.detail === 'string' ? body.detail : 'request_failed',
    );
  }
  return body as T;
}

export function fetchMarketplaceCompany(base: string, token: string) {
  return call<MarketplaceCompany>(`${base}/api/company`, token);
}

export function setMembersCanInstall(base: string, token: string, usersEnabled: boolean) {
  return call<MarketplaceCompany>(`${base}/api/company`, token, {
    method: 'POST',
    body: JSON.stringify({ usersEnabled }),
  });
}

export function setCompanyApp(base: string, token: string, slug: string, installed: boolean) {
  return call<MarketplaceCompany>(`${base}/api/company/apps/${encodeURIComponent(slug)}`, token, {
    method: installed ? 'POST' : 'DELETE',
  });
}

/** Published catalog apps matching `query` (first page, public endpoint). */
export async function searchMarketplaceCatalog(
  base: string,
  query: string,
): Promise<MarketplaceCatalogApp[]> {
  const params = new URLSearchParams({ page_size: '20' });
  if (query.trim()) params.set('q', query.trim());
  const origin = requireAbsoluteServiceUrl(base);
  const res = await fetch(`${origin}/api/apps?${params}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new MarketplaceApiError('request_failed');
  const body = (await res.json()) as { apps?: MarketplaceCatalogApp[] };
  return body.apps ?? [];
}
