import { isHostingAdminEnabled, useShelluiHosting } from '@/hooks/useShelluiHosting';
import { normalizeServiceOrigin } from '@/lib/emailServiceUrl';
import { requireAbsoluteServiceUrl } from '@/lib/serviceAuthFetch';
import { bearerFetch } from './shellAccessToken';

/** hosting-service base URL from host `hosting.url` (via SDK). */
export function useHostingBaseUrl(): string | null {
  const hosting = useShelluiHosting();
  if (!isHostingAdminEnabled(hosting)) return null;
  return normalizeServiceOrigin(hosting?.url);
}

export type HostingAccess = {
  company_id: number;
  status: 'none' | 'pending' | 'approved' | 'denied';
  requested_at: string | null;
  requested_by_id: number | null;
  reviewed_at: string | null;
  reviewed_by_id: number | null;
  notes: string;
};

export type HostingApp = {
  id: string;
  name: string;
  slug: string;
  company_id: number;
  display_name: string;
  expires_at?: string | null;
  current_deployment_id: string | null;
  urls?: { url?: string };
  created_at: string;
  updated_at: string;
};

export type HostingDeployment = {
  id: string;
  app_id: string;
  app_version: string;
  shellui_version: string;
  status: string;
  pinned: boolean;
  storage_prefix: string;
  deployed_by_id: number | null;
  artifact_size: number;
  urls?: { url?: string };
  created_at: string;
  updated_at: string;
  finalized_at: string | null;
};

export type HostingStatsSnapshot = {
  company_id: number | null;
  apps: number;
  deployments: number;
  deployments_by_status: Record<string, number>;
  active_deployments: number;
  access: {
    pending: number;
    approved: number;
    denied: number;
  };
  artifact_bytes: number;
};

function parseErrorMessage(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const o = body as Record<string, unknown>;
  if (typeof o.message === 'string') return o.message;
  if (typeof o.detail === 'string') return o.detail;
  if (typeof o.error === 'string') return o.error;
  return fallback;
}

function hostingServiceUrl(hostingBaseUrl: string, path: string): string {
  const base = requireAbsoluteServiceUrl(hostingBaseUrl);
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}/hosting/v1${suffix}`;
}

export async function hostingFetch<T>(
  hostingBaseUrl: string,
  accessToken: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const url = hostingServiceUrl(hostingBaseUrl, path);
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await bearerFetch(url, { ...init, headers }, accessToken);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(parseErrorMessage(body, response.statusText || 'Request failed'));
  }
  return body as T;
}

export async function fetchHostingAccess(
  hostingBaseUrl: string,
  accessToken: string,
): Promise<HostingAccess> {
  return hostingFetch(hostingBaseUrl, accessToken, '/access');
}

export async function requestHostingAccess(
  hostingBaseUrl: string,
  accessToken: string,
): Promise<HostingAccess> {
  return hostingFetch(hostingBaseUrl, accessToken, '/access/request', { method: 'POST' });
}

export async function fetchHostingApps(
  hostingBaseUrl: string,
  accessToken: string,
): Promise<HostingApp[]> {
  return hostingFetch(hostingBaseUrl, accessToken, '/apps');
}

export async function fetchHostingApp(
  hostingBaseUrl: string,
  accessToken: string,
  appName: string,
): Promise<HostingApp> {
  return hostingFetch(hostingBaseUrl, accessToken, `/apps/${encodeURIComponent(appName)}`);
}

export async function fetchHostingDeployments(
  hostingBaseUrl: string,
  accessToken: string,
  appName: string,
): Promise<HostingDeployment[]> {
  return hostingFetch(
    hostingBaseUrl,
    accessToken,
    `/apps/${encodeURIComponent(appName)}/deployments`,
  );
}

export async function rollbackHostingDeployment(
  hostingBaseUrl: string,
  accessToken: string,
  appName: string,
  deploymentId: string,
): Promise<HostingDeployment> {
  return hostingFetch(
    hostingBaseUrl,
    accessToken,
    `/apps/${encodeURIComponent(appName)}/deployments/${encodeURIComponent(deploymentId)}/rollback`,
    { method: 'POST' },
  );
}

export async function renewHostingAppExpiry(
  hostingBaseUrl: string,
  accessToken: string,
  appRef: string,
): Promise<HostingApp> {
  return hostingFetch(
    hostingBaseUrl,
    accessToken,
    `/apps/${encodeURIComponent(appRef)}/renew-expiry`,
    { method: 'POST' },
  );
}

export async function deleteHostingApp(
  hostingBaseUrl: string,
  accessToken: string,
  appRef: string,
): Promise<void> {
  const url = hostingServiceUrl(hostingBaseUrl, `/apps/${encodeURIComponent(appRef)}`);
  const response = await bearerFetch(
    url,
    {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
      },
    },
    accessToken,
  );
  if (response.status === 204) return;
  const body = await response.json().catch(() => null);
  throw new Error(parseErrorMessage(body, response.statusText || 'Request failed'));
}

export async function fetchHostingStats(
  hostingBaseUrl: string,
  accessToken: string,
): Promise<HostingStatsSnapshot> {
  return hostingFetch(hostingBaseUrl, accessToken, '/stats');
}

export type HostingDeployToken = {
  id: string;
  name: string;
  prefix: string;
  created_by_id: number | null;
  created_at: string | null;
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
};

export type HostingDeployTokenCreated = HostingDeployToken & { token: string };

export async function fetchHostingDeployTokens(
  hostingBaseUrl: string,
  accessToken: string,
): Promise<HostingDeployToken[]> {
  return hostingFetch(hostingBaseUrl, accessToken, '/deploy-tokens');
}

export async function createHostingDeployToken(
  hostingBaseUrl: string,
  accessToken: string,
  body: { name: string; expires_in_days?: number },
): Promise<HostingDeployTokenCreated> {
  return hostingFetch(hostingBaseUrl, accessToken, '/deploy-tokens', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function revokeHostingDeployToken(
  hostingBaseUrl: string,
  accessToken: string,
  tokenId: string,
): Promise<HostingDeployToken> {
  return hostingFetch(
    hostingBaseUrl,
    accessToken,
    `/deploy-tokens/${encodeURIComponent(tokenId)}/revoke`,
    { method: 'POST' },
  );
}

/** GitHub Actions workflow that updates the preview in hosting.slug with a deploy token secret. */
export function buildDeployWorkflowSnippet(): string {
  return [
    'name: Preview',
    'on:',
    '  push:',
    '    branches: [main]',
    'jobs:',
    '  preview:',
    '    runs-on: ubuntu-latest',
    '    permissions:',
    '      contents: read',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-node@v4',
    '        with:',
    '          node-version: 22',
    '      - run: npm ci',
    '      # Updates the preview saved in hosting.slug (shellui.config.json)',
    '      - run: npx shellui deploy --build',
    '        env:',
    '          SHELLUI_DEPLOY_TOKEN: ${{ secrets.SHELLUI_DEPLOY_TOKEN }}',
    '',
  ].join('\n');
}
