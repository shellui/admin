import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from '@/i18n';
import { EmailRuleFormPage } from '@/features/email/pages/EmailRuleFormPage';
import type { EmailCatalogEvent, EmailLibraryTemplate, EmailRule } from '@/lib/emailTypes';

const emailApi = vi.hoisted(() => ({
  fetchCatalog: vi.fn(),
  fetchRule: vi.fn(),
  fetchLibrary: vi.fn(),
  createRule: vi.fn(),
  patchRule: vi.fn(),
  deleteRule: vi.fn(),
}));

vi.mock('@/hooks/useShelluiAccessToken', () => ({
  useShelluiAccessToken: () => 'token',
}));

vi.mock('@/features/email/useEmailApi', () => ({
  useEmailApi: () => ({
    api: emailApi,
    canManage: true,
    baseUrl: 'https://email.shellui.com',
    companyId: 1,
  }),
}));

const userTheme = vi.hoisted(() => ({
  name: 'ocean',
  label: 'Ocean',
  colors: { primary: '#0a66c2' },
}));

vi.mock('@/features/email/useEmailThemes', () => ({
  useEmailThemes: () => ({ themes: [userTheme], current: userTheme }),
}));

vi.mock('@/features/email/components/EmailCopyEditor', () => ({
  EmailCopyEditor: ({ templateId }: { templateId: number }) => <p>Copy editor {templateId}</p>,
}));

vi.mock('@/features/actions/useWebhookPageMeta', () => ({
  useWebhookPageMeta: () => ({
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
  }),
}));

function catalogEvent(overrides: Partial<EmailCatalogEvent> = {}): EmailCatalogEvent {
  return {
    service: 'identity',
    eventType: 'identity.user.invited',
    templateKey: 'identity.user.invited',
    label: 'Invitation',
    laneClass: 'auth',
    defaultLane: 'auth',
    defaultEnabled: true,
    category: 'auth',
    defaultTtlSeconds: null,
    variables: [],
    linkToken: 'invitation_url',
    defaultTemplate: 'barebone.invite',
    suggested: {},
    ...overrides,
  };
}

function design(id: number, key: string, name: string): EmailLibraryTemplate {
  return {
    id,
    key,
    set: key.split('.')[0] ?? '',
    name,
    builtIn: true,
    companyId: null,
    subject: '',
    preheader: '',
    updatedAt: null,
    html: '',
  };
}

const library = {
  sets: [
    { key: 'barebone', name: 'Barebone' },
    { key: 'studio', name: 'Studio' },
  ],
  templates: [
    design(3, 'barebone.invite', 'Barebone invite'),
    design(4, 'barebone.alert', 'Barebone alert'),
    design(7, 'studio.invite', 'Studio invite'),
  ],
};

function rule(overrides: Partial<EmailRule> = {}): EmailRule {
  return {
    id: 9,
    service: 'identity',
    eventType: 'identity.user.invited',
    enabled: true,
    recipientMode: 'hints',
    staticRecipients: [],
    language: '',
    templateId: 15,
    builtIn: false,
    newsletterId: null,
    createdAt: '2026-10-03T12:00:00Z',
    updatedAt: '2026-10-03T12:00:00Z',
    ...overrides,
  };
}

function renderForm(path = '/identity/webhooks/email/new') {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/:service/webhooks/email/new"
            element={<EmailRuleFormPage />}
          />
          <Route
            path="/:service/webhooks"
            element={<p>Rules</p>}
          />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe('EmailRuleFormPage for the Dashboard emails', () => {
  afterEach(async () => {
    cleanup();
    for (const fn of Object.values(emailApi)) fn.mockReset();
    await i18n.changeLanguage('en');
  });

  it('offers only saas-declared events and posts the rule with service saas', async () => {
    emailApi.fetchCatalog.mockResolvedValue({
      events: [
        catalogEvent({
          service: 'saas',
          eventType: 'saas.project.member_invited',
          templateKey: 'saas.project.member_invited',
          label: 'Project member invited',
        }),
        catalogEvent(),
        catalogEvent({
          service: 'hosting',
          eventType: 'hosting.deployment.failed',
          label: 'Deployment failed',
        }),
        catalogEvent({
          service: 'email',
          eventType: 'email.newsletter.requested',
          label: 'Newsletter sign-up',
        }),
      ],
      authLinkHosts: [],
    });
    emailApi.fetchLibrary.mockResolvedValue(library);
    emailApi.createRule.mockResolvedValue(
      rule({ id: 31, service: 'saas', eventType: 'saas.project.member_invited', templateId: 33 }),
    );
    emailApi.fetchRule.mockResolvedValue(
      rule({ id: 31, service: 'saas', eventType: 'saas.project.member_invited', templateId: 33 }),
    );

    renderForm('/saas/webhooks/email/new');
    const invited = await screen.findByRole('radio', { name: /Project member invited/ });
    expect(
      screen.getAllByRole('radio', { name: /saas\.|identity\.|hosting\.|email\./ }),
    ).toHaveLength(1);
    expect(screen.queryByRole('radio', { name: /Invitation$/ })).toBeNull();
    expect(screen.queryByRole('radio', { name: /Deployment failed/ })).toBeNull();
    expect(screen.queryByRole('radio', { name: /Newsletter sign-up/ })).toBeNull();

    fireEvent.click(invited);
    fireEvent.click(screen.getByRole('button', { name: 'Create email rule' }));
    await waitFor(() =>
      expect(emailApi.createRule).toHaveBeenCalledWith(
        expect.objectContaining({
          event_type: 'saas.project.member_invited',
          service: 'saas',
        }),
      ),
    );
  });
});
