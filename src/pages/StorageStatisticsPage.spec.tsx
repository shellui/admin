import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import i18n from '@/i18n';
import { StorageStatisticsPage } from '@/pages/StorageStatisticsPage';
import type { StorageStatsSnapshot } from '@/lib/storageStatsApi';

function token(metadata: Record<string, unknown>): string {
  const body = btoa(JSON.stringify({ company_id: 7, user_id: 4, user_metadata: metadata }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `h.${body}.s`;
}

const snapshot: StorageStatsSnapshot = {
  scope_company_id: 7,
  object_count: 3,
  total_bytes: 4096,
  total_bytes_display: '4.0 KiB',
  bucket_count: 1,
  company_count: 1,
  document_count: 0,
  document_bytes: 0,
  document_bytes_display: '0 B',
  uploads_24h: 0,
  uploads_7d: 0,
  uploads_30d: 0,
  bytes_7d: 0,
  bytes_7d_display: '0 B',
  by_family: [],
  by_bucket: [],
  by_app: [
    {
      app_id: 'notes',
      app_name: 'Notes',
      company_bytes: 2048,
      user_bytes: 1024,
      total_bytes: 3072,
      object_count: 4,
    },
  ],
  by_mime: [],
  quotas: [],
  daily_series: [],
  recent: [],
  generated_at: null,
};

const session = vi.hoisted(() => ({ token: '' as string | null }));
const storage = vi.hoisted(() => ({ url: 'https://storage.example.com' as string | null }));
const statsApi = vi.hoisted(() => ({ fetchStorageStats: vi.fn() }));
const appApi = vi.hoisted(() => ({ clearAppStorage: vi.fn() }));
const confirm = vi.hoisted(() => ({ confirmAction: vi.fn(async () => true) }));

vi.mock('@/hooks/useShelluiAccessToken', () => ({
  useShelluiAccessToken: () => session.token,
}));
vi.mock('@/lib/storageStatsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/storageStatsApi')>()),
  useStorageBaseUrl: () => storage.url,
  fetchStorageStats: statsApi.fetchStorageStats,
}));
vi.mock('@/lib/appStorageApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/appStorageApi')>()),
  clearAppStorage: appApi.clearAppStorage,
}));
vi.mock('@/lib/confirmAction', () => ({ confirmAction: confirm.confirmAction }));
vi.mock('@/components/DashboardScheduledJobsSection', () => ({
  DashboardScheduledJobsSection: () => null,
}));

function renderPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <StorageStatisticsPage />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe('StorageStatisticsPage app storage', () => {
  beforeEach(() => {
    session.token = token({ is_company_owner: true, is_staff: false });
    storage.url = 'https://storage.example.com';
    statsApi.fetchStorageStats.mockResolvedValue(snapshot);
    appApi.clearAppStorage.mockResolvedValue({ deleted: 4, scope: 'all' });
    confirm.confirmAction.mockResolvedValue(true);
  });

  afterEach(async () => {
    cleanup();
    vi.clearAllMocks();
    await i18n.changeLanguage('en');
  });

  it('renders per-app usage from by_app', async () => {
    renderPage();
    expect(await screen.findByText('App storage')).toBeTruthy();
    expect(screen.getByText('Notes')).toBeTruthy();
    expect(screen.getByText('notes')).toBeTruthy();
    expect(screen.getByText('2.0 KiB')).toBeTruthy();
    expect(screen.getByText('1.0 KiB')).toBeTruthy();
    expect(screen.getByText('3.0 KiB')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
  });

  it('hides the app table body when by_app is missing', async () => {
    statsApi.fetchStorageStats.mockResolvedValue({ ...snapshot, by_app: undefined });
    renderPage();
    expect(await screen.findByText('No app storage yet.')).toBeTruthy();
    expect(screen.queryByText('Notes')).toBeNull();
  });

  it('clears all app data after the owner confirms', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Clear' }));
    expect(await screen.findByText('Cleared stored data for Notes.')).toBeTruthy();
    expect(confirm.confirmAction).toHaveBeenCalled();
    expect(appApi.clearAppStorage).toHaveBeenCalledWith(
      'https://storage.example.com',
      session.token,
      'notes',
      'all',
    );
  });

  it('hides Clear for a regular member', async () => {
    session.token = token({ is_company_owner: false, is_staff: false });
    renderPage();
    expect(await screen.findByText('Notes')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });

  it('lets staff clear only their own company row and shows all-user bytes', async () => {
    session.token = token({ is_company_owner: false, is_staff: true });
    statsApi.fetchStorageStats.mockResolvedValue({
      ...snapshot,
      by_app: [
        {
          app_id: 'notes',
          app_name: 'Notes',
          company_id: 7,
          company_bytes: 2048,
          user_bytes: 1024,
          all_users_bytes: 4096,
          total_bytes: 6144,
          object_count: 4,
        },
        {
          app_id: 'crm',
          app_name: 'CRM',
          company_id: 99,
          company_bytes: 512,
          user_bytes: 0,
          all_users_bytes: 1024,
          total_bytes: 1536,
          object_count: 2,
        },
      ],
    });
    renderPage();
    expect(await screen.findByText('CRM')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByText('99')).toBeTruthy();
    expect(screen.getByText('Users')).toBeTruthy();
    expect(screen.getByText('6.0 KiB')).toBeTruthy();
    expect(screen.getByText('1.5 KiB')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Clear' })).toHaveLength(1);
    expect(screen.getByText('Other company')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(await screen.findByText('Cleared stored data for Notes.')).toBeTruthy();
    expect(appApi.clearAppStorage).toHaveBeenCalledWith(
      'https://storage.example.com',
      session.token,
      'notes',
      'all',
    );
    expect(appApi.clearAppStorage).not.toHaveBeenCalledWith(
      'https://storage.example.com',
      session.token,
      'crm',
      'all',
    );
  });
});
