import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import { MarketplacePage } from '@/pages/MarketplacePage';
import { MarketplaceApiError, type MarketplaceCompany } from '@/lib/marketplaceApi';

const company: MarketplaceCompany = {
  usersEnabled: false,
  companyApps: [{ slug: 'crm', name: 'CRM', tagline: 'Deals', icon: '', installCount: 3 }],
  stats: { companyApps: 1, members: 2, userInstalls: 4, catalogApps: 9 },
  topApps: [{ slug: 'notes', name: 'Notes', installs: 4 }],
};

const api = vi.hoisted(() => ({
  fetchMarketplaceCompany: vi.fn(),
  setMembersCanInstall: vi.fn(),
  setCompanyApp: vi.fn(),
  searchMarketplaceCatalog: vi.fn(),
}));

const marketplace = vi.hoisted(() => ({
  url: 'https://api.marketplace.example' as string | null,
  unusable: false,
}));

vi.mock('@/hooks/useShelluiAccessToken', () => ({ useShelluiAccessToken: () => 'token' }));
vi.mock('@/hooks/useShelluiMarketplace', () => ({
  useShelluiMarketplace: () => marketplace.url,
  useShelluiMarketplaceUrlUnusable: () => marketplace.unusable,
}));
vi.mock('@/lib/marketplaceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/marketplaceApi')>()),
  ...api,
}));

function renderPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MarketplacePage />
    </I18nextProvider>,
  );
}

describe('MarketplacePage', () => {
  beforeEach(() => {
    api.fetchMarketplaceCompany.mockResolvedValue(company);
    api.searchMarketplaceCatalog.mockResolvedValue([
      { slug: 'crm', name: 'CRM', tagline: 'Deals', icon: '', installCount: 3 },
      { slug: 'notes', name: 'Notes', tagline: 'Write', icon: '', installCount: 4 },
    ]);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    marketplace.url = 'https://api.marketplace.example';
    marketplace.unusable = false;
  });

  it('does not ask to sign in when the marketplace URL is not absolute', () => {
    marketplace.url = null;
    marketplace.unusable = true;
    renderPage();
    expect(screen.getByText('Marketplace URL not configured')).toBeTruthy();
    expect(
      screen.queryByText('Sign in to manage Shellui Marketplace for your company.'),
    ).toBeNull();
    expect(api.fetchMarketplaceCompany).not.toHaveBeenCalled();
  });

  it('shows stats and the member installs switch off by default', async () => {
    renderPage();
    expect(await screen.findByText('Members with apps')).toBeTruthy();
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('CRM')).toBeTruthy();
  });

  it('shows the switch result next to it', async () => {
    api.setMembersCanInstall.mockResolvedValue({ ...company, usersEnabled: true });
    renderPage();
    fireEvent.click(await screen.findByRole('switch'));
    expect(await screen.findByText('Marketplace now records member installs.')).toBeTruthy();
    expect(api.setMembersCanInstall).toHaveBeenCalledWith(
      'https://api.marketplace.example',
      'token',
      true,
    );
  });

  it('adds a catalog app for every member and lists only apps not added yet', async () => {
    api.setCompanyApp.mockResolvedValue(company);
    renderPage();
    const add = await screen.findByRole('button', { name: 'Add for everyone' });
    expect(screen.getAllByRole('button', { name: 'Add for everyone' })).toHaveLength(1);
    fireEvent.click(add);
    expect(await screen.findByText('Added for every member.')).toBeTruthy();
    expect(api.setCompanyApp).toHaveBeenCalledWith(
      'https://api.marketplace.example',
      'token',
      'notes',
      true,
    );
  });

  it('explains a refusal inline when the user is not a company admin', async () => {
    api.setCompanyApp.mockRejectedValue(new MarketplaceApiError('company_admin_required'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('Only company admins can change this.')).toBeTruthy();
  });

  it('shows the load error key as text', async () => {
    api.fetchMarketplaceCompany.mockRejectedValue(new MarketplaceApiError('company_required'));
    renderPage();
    expect(await screen.findByText('Your account is not part of a company.')).toBeTruthy();
  });
});
