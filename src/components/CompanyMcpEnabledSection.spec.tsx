import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import { CompanyMcpEnabledSection } from '@/components/CompanyMcpEnabledSection';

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
  });

  it('loads the policy and lets an owner turn MCP off', async () => {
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
      const patch = fetchMock.mock.calls.find(
        (call) => (call[1] as RequestInit | undefined)?.method === 'PATCH',
      );
      expect(patch).toBeTruthy();
      expect(JSON.parse(String((patch?.[1] as RequestInit).body))).toEqual({ mcp_enabled: false });
    });
    expect(await screen.findByText('MCP is disabled for this company.')).toBeTruthy();
  });

  it('does not let a regular member change the toggle', async () => {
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
  });
});
