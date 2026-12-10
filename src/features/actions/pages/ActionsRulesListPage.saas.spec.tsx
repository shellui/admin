import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import i18n from '@/i18n';
import { ActionsRulesListPage } from '@/features/actions/pages/ActionsRulesListPage';

vi.mock('@/hooks/useShelluiAccessToken', () => ({
  useShelluiAccessToken: () => 'token',
}));

vi.mock('@/lib/jwtCompany', () => ({
  getIsCompanyOwnerFromJwt: () => true,
}));

// The Dashboard has no webhook API: no base URL, so no webhook client.
const meta = vi.hoisted(() => ({
  value: {
    service: {
      key: 'saas',
      labelKey: 'webhooksServiceSaas',
      badgeKey: 'webhooksBadgeSaas',
      pageTitleKey: 'webhooksPageTitleSaas',
      deliveriesPageTitleKey: 'webhooksDeliveriesPageTitleSaas',
      descriptionKey: 'webhooksPageDescriptionSaas',
      eventScopeKey: 'webhooksEventScopeSaas',
      baseUrl: null,
    },
    serviceConfigured: false,
  },
  actions: { api: null, companyId: 1, serviceConfigured: false },
}));

vi.mock('@/features/actions/useWebhookPageMeta', () => ({
  useWebhookPageMeta: () => meta.value,
}));

vi.mock('@/features/actions/useActionsApi', () => ({
  useActionsApi: () => meta.actions,
}));

const emailApi = vi.hoisted(() => ({
  fetchRules: vi.fn(),
  fetchTemplates: vi.fn(),
  patchRule: vi.fn(),
  deleteRule: vi.fn(),
}));
const fetchRules = emailApi.fetchRules;

vi.mock('@/features/email/useEmailApi', () => ({
  useEmailApi: () => ({ api: emailApi, canManage: true, baseUrl: '' }),
}));

function renderPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/saas/webhooks']}>
        <ActionsRulesListPage />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe('ActionsRulesListPage for the Dashboard events', () => {
  afterEach(async () => {
    cleanup();
    fetchRules.mockReset();
    emailApi.fetchTemplates.mockReset();
    await i18n.changeLanguage('en');
  });

  it('lists email rules of the saas service and offers email rules only', async () => {
    emailApi.fetchTemplates.mockResolvedValue([]);
    fetchRules.mockResolvedValue([
      {
        id: 9,
        service: 'saas',
        eventType: 'saas.project.member_invited',
        enabled: true,
        recipientMode: 'hints',
        staticRecipients: [],
        language: '',
        templateId: 21,
        builtIn: false,
        newsletterId: null,
        createdAt: '2026-12-10T00:00:00Z',
        updatedAt: '2026-12-10T00:00:00Z',
      },
    ]);
    renderPage();
    expect((await screen.findAllByText('saas.project.member_invited')).length).toBeGreaterThan(0);
    expect(fetchRules).toHaveBeenCalledWith('saas');
    expect(screen.getByRole('heading', { name: /Dashboard email and webhooks/ })).toBeTruthy();
    // No webhook API: no webhook rule button, no delivery log tab, no "not configured" notice.
    expect(screen.getByRole('link', { name: 'Create email rule' })).toBeTruthy();
    expect(screen.queryByText('Create webhook rule')).toBeNull();
    expect(screen.queryByRole('link', { name: /Delivery logs/ })).toBeNull();
    expect(screen.queryByText(/Email is not configured/)).toBeNull();
  });

  it('reads in French', async () => {
    await i18n.changeLanguage('fr');
    emailApi.fetchTemplates.mockResolvedValue([]);
    fetchRules.mockResolvedValue([]);
    renderPage();
    expect(
      await screen.findByRole('heading', { name: /E-mail et webhooks du tableau de bord/ }),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Journaux de livraison/ })).toBeNull();
  });
});
