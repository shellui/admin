import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import { ApplicationSettingsPanel } from '@/components/ApplicationSettingsPanel';

function token(metadata: Record<string, unknown>): string {
  const body = btoa(JSON.stringify({ company_id: 7, user_id: 4, user_metadata: metadata }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `h.${body}.s`;
}

const session = vi.hoisted(() => ({ token: '' as string | null }));
const storage = vi.hoisted(() => ({ url: 'https://storage.example.com' as string | null }));
const api = vi.hoisted(() => ({
  fetchAppStorageUsage: vi.fn(),
  clearAppStorage: vi.fn(),
}));
const confirm = vi.hoisted(() => ({ confirmAction: vi.fn(async () => true) }));

vi.mock('@/hooks/useShelluiAccessToken', () => ({
  useShelluiAccessToken: () => session.token,
}));
vi.mock('@/lib/storageStatsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/storageStatsApi')>()),
  useStorageBaseUrl: () => storage.url,
}));
vi.mock('@/lib/appStorageApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/appStorageApi')>()),
  fetchAppStorageUsage: api.fetchAppStorageUsage,
  clearAppStorage: api.clearAppStorage,
}));
vi.mock('@/lib/confirmAction', () => ({ confirmAction: confirm.confirmAction }));

function renderPanel(capabilities?: string[]) {
  return render(
    <I18nextProvider i18n={i18n}>
      <ApplicationSettingsPanel
        appId="notes"
        appName="Notes"
        capabilities={capabilities}
      />
    </I18nextProvider>,
  );
}

describe('ApplicationSettingsPanel', () => {
  beforeEach(() => {
    session.token = token({ is_company_owner: false, is_staff: false });
    storage.url = 'https://storage.example.com';
    api.fetchAppStorageUsage.mockResolvedValue({
      user_bytes: 1024,
      company_bytes: 2048,
      total_bytes: 3072,
      limit_bytes: 1048576,
    });
    api.clearAppStorage.mockResolvedValue({ deleted: 2, scope: 'me' });
    confirm.confirmAction.mockResolvedValue(true);
  });

  afterEach(async () => {
    cleanup();
    vi.clearAllMocks();
    await i18n.changeLanguage('en');
  });

  it('shows usage and lets a member clear their own data', async () => {
    renderPanel(['app-storage']);
    expect(await screen.findByText('1.0 KiB')).toBeTruthy();
    expect(screen.getByText('2.0 KiB')).toBeTruthy();
    expect(screen.queryByLabelText('Company data')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear app data' }));
    expect(await screen.findByText('App data cleared.')).toBeTruthy();
    expect(api.clearAppStorage).toHaveBeenCalledWith(
      'https://storage.example.com',
      session.token,
      'notes',
      'me',
    );
  });

  it('lets a company owner clear company data', async () => {
    session.token = token({ is_company_owner: true, is_staff: false });
    api.clearAppStorage.mockResolvedValue({ deleted: 1, scope: 'company' });
    renderPanel(['app-storage']);
    fireEvent.click(await screen.findByLabelText('Company data'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear app data' }));
    expect(await screen.findByText('App data cleared.')).toBeTruthy();
    expect(api.clearAppStorage).toHaveBeenCalledWith(
      'https://storage.example.com',
      session.token,
      'notes',
      'company',
    );
  });

  it('hides the panel when the app has no storage capability and no usage', async () => {
    api.fetchAppStorageUsage.mockResolvedValue({
      user_bytes: 0,
      company_bytes: 0,
      total_bytes: 0,
      limit_bytes: 1048576,
    });
    const { container } = renderPanel();
    await vi.waitFor(() => expect(api.fetchAppStorageUsage).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
});
