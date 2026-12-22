import { requireAbsoluteServiceUrl } from '@/lib/serviceAuthFetch';
import { bearerFetch } from '@/lib/shellAccessToken';

export type AppStorageClearScope = 'me' | 'company' | 'all';

export type AppStorageUsage = {
  user_bytes: number;
  company_bytes: number;
  total_bytes: number;
  limit_bytes: number;
};

export type AppStorageByAppRow = {
  app_id: string;
  app_name: string;
  company_id?: number;
  company_bytes: number;
  user_bytes: number;
  all_users_bytes?: number;
  total_bytes: number;
  object_count: number;
};

export class AppStorageApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AppStorageApiError';
    this.status = status;
    this.code = code;
  }
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Keep a slash in `acme/notes` so the storage route still matches. */
export function encodeAppStorageId(appId: string): string {
  return appId
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
}

function parseError(body: unknown, status: number): AppStorageApiError {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const code = str(record.error) || str(record.detail) || 'request_failed';
  const message =
    str(record.message) || str(record.detail) || str(record.error) || `Request failed (${status})`;
  return new AppStorageApiError(status, code, message);
}

async function storageCall(
  storageBaseUrl: string,
  accessToken: string,
  path: string,
  init: RequestInit = {},
): Promise<{ status: number; body: unknown }> {
  const base = requireAbsoluteServiceUrl(storageBaseUrl);
  const res = await bearerFetch(
    `${base}${path}`,
    {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    },
    accessToken,
  );
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

export function parseAppStorageUsage(body: unknown): AppStorageUsage {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  return {
    user_bytes: num(record.user_bytes),
    company_bytes: num(record.company_bytes),
    total_bytes: num(record.total_bytes),
    limit_bytes: num(record.limit_bytes),
  };
}

export function parseAppStorageByAppRow(value: unknown): AppStorageByAppRow | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const appId = str(record.app_id).trim();
  if (!appId) return null;
  const row: AppStorageByAppRow = {
    app_id: appId,
    app_name: str(record.app_name).trim(),
    company_bytes: num(record.company_bytes),
    user_bytes: num(record.user_bytes),
    total_bytes: num(record.total_bytes),
    object_count: num(record.object_count),
  };
  if (typeof record.company_id === 'number' && Number.isFinite(record.company_id)) {
    row.company_id = record.company_id;
  }
  if (typeof record.all_users_bytes === 'number' && Number.isFinite(record.all_users_bytes)) {
    row.all_users_bytes = record.all_users_bytes;
  }
  return row;
}

/** Missing or non-array `by_app` becomes an empty list for older storage-service builds. */
export function parseAppStorageByApp(value: unknown): AppStorageByAppRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(parseAppStorageByAppRow)
    .filter((row): row is AppStorageByAppRow => row !== null);
}

export async function fetchAppStorageUsage(
  storageBaseUrl: string,
  accessToken: string,
  appId: string,
): Promise<AppStorageUsage> {
  const { status, body } = await storageCall(
    storageBaseUrl,
    accessToken,
    `/storage/v1/apps/${encodeAppStorageId(appId)}/usage`,
  );
  if (status < 200 || status >= 300) throw parseError(body, status);
  return parseAppStorageUsage(body);
}

export async function fetchAppStorageBuckets(
  storageBaseUrl: string,
  accessToken: string,
): Promise<AppStorageByAppRow[]> {
  const { status, body } = await storageCall(storageBaseUrl, accessToken, '/storage/v1/apps');
  if (status < 200 || status >= 300) throw parseError(body, status);
  return parseAppStorageByApp(body);
}

export async function clearAppStorage(
  storageBaseUrl: string,
  accessToken: string,
  appId: string,
  scope: AppStorageClearScope,
): Promise<{ deleted: number; scope: string }> {
  const { status, body } = await storageCall(
    storageBaseUrl,
    accessToken,
    `/storage/v1/apps/${encodeAppStorageId(appId)}/clear`,
    { method: 'POST', body: JSON.stringify({ scope }) },
  );
  if (status < 200 || status >= 300) throw parseError(body, status);
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  return { deleted: num(record.deleted), scope: str(record.scope) || scope };
}

/**
 * Delete every object and the app bucket row. A 404 means the app never wrote
 * data, so uninstall can continue.
 */
export async function deleteAppStorageBucket(
  storageBaseUrl: string,
  accessToken: string,
  appId: string,
): Promise<{ deleted: number; missing: boolean }> {
  const { status, body } = await storageCall(
    storageBaseUrl,
    accessToken,
    `/storage/v1/apps/${encodeAppStorageId(appId)}/bucket`,
    { method: 'DELETE' },
  );
  if (status === 404) return { deleted: 0, missing: true };
  if (status < 200 || status >= 300) throw parseError(body, status);
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  return { deleted: num(record.deleted), missing: false };
}

export function appUsesStorage(capabilities: unknown): boolean {
  return Array.isArray(capabilities) && capabilities.some((item) => item === 'app-storage');
}

export function appStorageUsageTotal(usage: AppStorageUsage | null | undefined): number {
  if (!usage) return 0;
  return usage.total_bytes || usage.user_bytes + usage.company_bytes;
}
