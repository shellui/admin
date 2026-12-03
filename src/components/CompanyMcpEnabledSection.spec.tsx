import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import { CompanyMcpEnabledSection } from '@/components/CompanyMcpEnabledSection';

const { confirm } = vi.hoisted(() => ({ confirm: vi.fn(async () => true) }));

vi.mock('@/lib/shelluiConfirm', () => ({ askShelluiConfirm: confirm }));

function sessionToken(claims: Record<string, unknown> = {}): string {
  const body = btoa(
    JSON.stringify({
      company_id: 7,
      user_id: 4,
      user_metadata: { is_company_owner: true, is_staff: false },
      ...claims,
    }),
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `h.${body}.s`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const company = {
  id: 7,
  name: 'Acme',
  slug: 'acme',
  owners: [4],
  access_mode: 'public',
  allowed_email_domains: [],
  desktop_redirect_schemes: [],
  allow_desktop_dev_scheme: false,
  mcp_enabled: true,
};

describe('CompanyMcpEnabledSection', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    confirm.mockReset();
    confirm.mockResolvedValue(true);
  });

  it('loads the policy and lets an owner turn MCP off after confirming', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        return jsonResponse({ ...company, mcp_enabled: false });
      }
      return jsonResponse(company);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <I18nextProvider i18n={i18n}>
        <CompanyMcpEnabledSection accessToken={sessionToken()} />
      </I18nextProvider>,
    );

    const toggle = await screen.findByRole('switch', { name: 'MCP enabled' });
    expect(
      (toggle as HTMLButtonElement).getAttribute('aria-checked') ??
        toggle.getAttribute('data-state'),
    ).toMatch(/true|checked/);

    fireEvent.click(toggle);
    await waitFor(() => {
      expect(confirm).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Turn MCP off?',
          description: 'All agents in this company will disconnect within about 15 seconds.',
        }),
      );
    });
    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(
        (call) => (call[1] as RequestInit | undefined)?.method === 'PATCH',
      );
      expect(patch).toBeTruthy();
      expect(JSON.parse(String((patch?.[1] as RequestInit).body))).toEqual({ mcp_enabled: false });
    });
    expect(await screen.findByText('MCP is disabled for this company.')).toBeTruthy();
  });

  it('does not patch when the owner cancels the confirm dialog', async () => {
    confirm.mockResolvedValue(false);
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse(company),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <I18nextProvider i18n={i18n}>
        <CompanyMcpEnabledSection accessToken={sessionToken()} />
      </I18nextProvider>,
    );

    fireEvent.click(await screen.findByRole('switch', { name: 'MCP enabled' }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(fetchMock.mock.calls.some((call) => call[1]?.method === 'PATCH')).toBe(false);
    const toggle = screen.getByRole('switch', { name: 'MCP enabled' });
    expect(
      (toggle as HTMLButtonElement).getAttribute('aria-checked') ??
        toggle.getAttribute('data-state'),
    ).toMatch(/true|checked/);
  });

  it('shows why the switch is disabled for a regular member', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(company)),
    );
    render(
      <I18nextProvider i18n={i18n}>
        <CompanyMcpEnabledSection
          accessToken={sessionToken({
            user_id: 9,
            user_metadata: { is_company_owner: false, is_staff: false },
          })}
        />
      </I18nextProvider>,
    );
    const toggle = await screen.findByRole('switch', { name: 'MCP enabled' });
    expect(toggle.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Only owners and staff can change this.')).toBeTruthy();
  });

  it('shows an inline error when the server ignores the change', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        const { mcp_enabled: _ignored, ...rest } = company;
        return jsonResponse(rest);
      }
      return jsonResponse(company);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <I18nextProvider i18n={i18n}>
        <CompanyMcpEnabledSection accessToken={sessionToken()} />
      </I18nextProvider>,
    );

    fireEvent.click(await screen.findByRole('switch', { name: 'MCP enabled' }));
    expect(await screen.findByText('The server did not save this change.')).toBeTruthy();
    const toggle = screen.getByRole('switch', { name: 'MCP enabled' });
    expect(
      (toggle as HTMLButtonElement).getAttribute('aria-checked') ??
        toggle.getAttribute('data-state'),
    ).toMatch(/true|checked/);
  });
});
