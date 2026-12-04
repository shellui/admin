import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import shellui from '@shellui/sdk';
import i18n from '@/i18n';
import { appVersionLabel } from '@/lib/appVersion';
import { snapshotTrustedShellSettings } from '@/lib/trustedShellSettings';
import { AdminShellLayout } from '@/layouts/AdminShellLayout';

const hooks = vi.hoisted(() => ({
  isStaff: true,
  developerMode: false,
  email: { url: 'http://localhost:8003/', showInAdmin: true as boolean | undefined },
  storage: { url: null as string | null },
  hosting: { url: null as string | null },
  ai: { url: null as string | null } as { url: string | null; showInAdmin?: boolean },
  marketplace: null as string | null,
}));

vi.mock('@/hooks/useShelluiMarketplace', () => ({
  useShelluiMarketplace: () => hooks.marketplace,
}));

vi.mock('@/hooks/useShelluiIsStaff', () => ({
  useShelluiIsStaff: () => hooks.isStaff,
}));

vi.mock('@/hooks/useShelluiEmail', () => ({
  useShelluiEmail: () => hooks.email,
}));

vi.mock('@/hooks/useShelluiStorage', () => ({
  useShelluiStorage: () => hooks.storage,
}));

vi.mock('@/hooks/useShelluiHosting', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useShelluiHosting')>()),
  useShelluiHosting: () => hooks.hosting,
}));

vi.mock('@/hooks/useShelluiAiService', () => ({
  useShelluiAiService: () => hooks.ai,
}));

vi.mock('@/hooks/useIsMobile', () => ({
  useIsMobile: () => false,
}));

vi.mock('@/hooks/useShelluiDeveloperMode', () => ({
  useShelluiDeveloperMode: () => hooks.developerMode,
}));

function sectionHrefs(title: RegExp): string[] {
  const header = screen.getByRole('button', { name: title });
  const group = header.parentElement;
  if (!group) return [];
  return [...group.querySelectorAll('a')].map((link) => link.getAttribute('href') ?? '');
}

function renderShell() {
  shellui.addMessageListener = () => () => {};
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/']}>
        <AdminShellLayout />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

function setExtraServiceUrls() {
  hooks.storage = { url: 'https://storage.example' };
  hooks.hosting = { url: 'https://hosting.example' };
  hooks.ai = { url: 'https://ai.example' };
}

describe('service Django admin links', () => {
  afterEach(async () => {
    cleanup();
    hooks.isStaff = true;
    hooks.developerMode = false;
    hooks.email = { url: 'http://localhost:8003/', showInAdmin: true };
    hooks.storage = { url: null };
    hooks.hosting = { url: null };
    hooks.ai = { url: null };
    await i18n.changeLanguage('en');
  });

  it('shows staff Django admin for Email and puts Identity statistics before it', () => {
    renderShell();

    const identityHrefs = sectionHrefs(/^Identity/);
    expect(identityHrefs.at(-2)).toBe('/identity/statistics');
    expect(identityHrefs.at(-1)).toBe('http://localhost:8000/admin/');

    const emailHrefs = sectionHrefs(/^Email/);
    expect(emailHrefs.at(-2)).toBe('/email/statistics');
    expect(emailHrefs.at(-1)).toBe('http://localhost:8003/admin/');

    const emailHeader = screen.getByRole('button', { name: /^Email/ });
    const emailAdmin = emailHeader.parentElement?.querySelector('a[target="_blank"]');
    expect(emailAdmin?.getAttribute('href')).toBe('http://localhost:8003/admin/');
    expect(emailAdmin?.getAttribute('rel')).toContain('noopener');
  });

  it('hides service URLs from sidebar section titles outside developer mode', () => {
    setExtraServiceUrls();
    renderShell();

    expect(screen.getByRole('button', { name: /^Identity/ }).textContent).not.toContain(
      'http://localhost:8000',
    );
    expect(screen.getByRole('button', { name: /^Email/ }).textContent).not.toContain(
      'http://localhost:8003',
    );
    for (const [title, url] of [
      [/^AI/, 'https://ai.example'],
      [/^Storage/, 'https://storage.example'],
      [/^Hosting/, 'https://hosting.example'],
    ] as const) {
      expect(screen.getByRole('button', { name: title }).textContent).not.toContain(url);
    }
  });

  it('shows service URLs in sidebar section titles in developer mode', () => {
    setExtraServiceUrls();
    hooks.developerMode = true;
    renderShell();

    expect(screen.getByRole('button', { name: /^Identity/ }).textContent).toContain(
      'http://localhost:8000',
    );
    expect(screen.getByRole('button', { name: /^Email/ }).textContent).toContain(
      'http://localhost:8003',
    );
    for (const [title, url] of [
      [/^AI/, 'https://ai.example'],
      [/^Storage/, 'https://storage.example'],
      [/^Hosting/, 'https://hosting.example'],
    ] as const) {
      expect(screen.getByRole('button', { name: title }).textContent).toContain(url);
    }
  });

  it('keeps developer docs between Identity statistics and Django admin', () => {
    hooks.developerMode = true;
    renderShell();
    expect(sectionHrefs(/^Identity/).slice(-4)).toEqual([
      '/identity/statistics',
      '/swagger',
      '/redoc',
      'http://localhost:8000/admin/',
    ]);
  });

  it('adds Email Swagger and ReDoc in developer mode before Django admin', () => {
    hooks.developerMode = true;
    renderShell();
    expect(sectionHrefs(/^Email/).slice(-4)).toEqual([
      '/email/statistics',
      '/email/swagger',
      '/email/redoc',
      'http://localhost:8003/admin/',
    ]);
  });

  it('hides Django admin links from company owners', () => {
    hooks.isStaff = false;
    renderShell();
    expect(screen.queryByRole('link', { name: /Django admin/ })).toBeNull();
    expect(sectionHrefs(/^Identity/).at(-1)).toBe('/identity/statistics');
    expect(sectionHrefs(/^Email/).at(-1)).toBe('/email/statistics');
  });

  it('hides Hosting when the service URL is not an absolute http(s) URL', () => {
    hooks.hosting = { url: '//evil.example' };
    renderShell();
    expect(screen.queryByRole('button', { name: /^Hosting/ })).toBeNull();
  });

  it('does not render a javascript href for an external nav item', () => {
    snapshotTrustedShellSettings({
      authBackendBaseUrl: 'https://id.example',
      administration: {
        title: 'Applications',
        navigation: [
          { label: 'Bad', path: 'bad', url: 'javascript:alert(1)', openIn: 'external' },
          { label: 'Files', path: 'files', url: 'https://files.example/', openIn: 'external' },
        ],
      },
    });
    renderShell();
    const hrefs = [...document.querySelectorAll('a')].map(
      (link) => link.getAttribute('href') ?? '',
    );
    expect(screen.queryByRole('link', { name: /Bad/ })).toBeNull();
    expect(hrefs).not.toContain('javascript:alert(1)');
    expect(hrefs).toContain('https://files.example/');
  });

  it('hides Email Django admin when the Email section is off', () => {
    hooks.email = { url: 'http://localhost:8003', showInAdmin: false };
    renderShell();
    expect(screen.queryByRole('button', { name: /^Email/ })).toBeNull();
    expect(screen.getAllByRole('link', { name: /Django admin/ })).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Django admin/ }).getAttribute('href')).toBe(
      'http://localhost:8000/admin/',
    );
  });
});

describe('sidebar version', () => {
  afterEach(() => {
    cleanup();
  });

  it('pins the package version at the bottom of the sidebar', () => {
    renderShell();
    const version = screen.getByText(appVersionLabel);
    const footer = version.closest('footer');
    const aside = version.closest('aside');
    expect(aside?.lastElementChild).toBe(footer);
    expect(footer?.className).toContain('text-xs');
    expect(footer?.className).toContain('text-muted-foreground');
    expect(appVersionLabel).toMatch(/^v\d+\.\d+\.\d+/);
  });
});

describe('AI sidebar navigation', () => {
  afterEach(async () => {
    cleanup();
    hooks.developerMode = false;
    hooks.isStaff = true;
    hooks.ai = { url: null };
    await i18n.changeLanguage('en');
  });

  it('shows the AI section with Statistics when aiService.url is missing', () => {
    hooks.isStaff = false;
    hooks.ai = { url: null };
    renderShell();

    expect(sectionHrefs(/^AI/)).toEqual(['/ai']);
    expect(screen.queryByRole('link', { name: /Agents/ })).toBeNull();
  });

  it('labels AI status as Statistics, uses the statistics icon, and places it below Agents', () => {
    hooks.isStaff = false;
    hooks.ai = { url: 'https://ai.example' };
    renderShell();

    expect(sectionHrefs(/^AI/)).toEqual(['/agents', '/ai']);
    const aiGroup = screen.getByRole('button', { name: /^AI/ }).parentElement;
    const aiStatistics = aiGroup?.querySelector('a[href="/ai"]');
    const identityHeader = screen.getByRole('button', { name: /^Identity/ });
    const identityStatistics = identityHeader.parentElement?.querySelector(
      'a[href="/identity/statistics"]',
    );
    expect(aiStatistics?.textContent).toContain('Statistics');
    expect(aiStatistics?.querySelector('svg')?.innerHTML).toBe(
      identityStatistics?.querySelector('svg')?.innerHTML,
    );
  });

  it('hides the AI section when aiService.showInAdmin is false', () => {
    hooks.isStaff = false;
    hooks.ai = { url: 'https://ai.example', showInAdmin: false };
    renderShell();

    expect(screen.queryByRole('button', { name: /^AI/ })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Agents' })).toBeNull();
    expect(document.querySelector('a[href="/ai"]')).toBeNull();
  });
});

describe('Marketplace sidebar section', () => {
  afterEach(() => {
    cleanup();
    hooks.developerMode = false;
    hooks.marketplace = null;
    hooks.storage = { url: null };
    hooks.hosting = { url: null };
  });

  it('stays hidden when the shell has no marketplace', () => {
    renderShell();
    expect(screen.queryByRole('button', { name: /^Marketplace/ })).toBeNull();
  });

  it('sits between Storage and Hosting when the shell turns it on', () => {
    hooks.storage = { url: 'https://storage.example' };
    hooks.hosting = { url: 'https://hosting.example' };
    hooks.marketplace = 'https://api.marketplace.example';
    renderShell();
    const titles = screen
      .getAllByRole('button')
      .map((button) => button.textContent ?? '')
      .filter((text) => /^(Storage|Marketplace|Hosting)/.test(text));
    expect(titles.map((text) => text.split(/\s/)[0])).toEqual([
      'Storage',
      'Marketplace',
      'Hosting',
    ]);
    expect(sectionHrefs(/^Marketplace/)).toEqual(['/marketplace']);
  });

  it('adds Swagger and ReDoc in developer mode', () => {
    hooks.marketplace = 'https://api.marketplace.example';
    hooks.developerMode = true;
    renderShell();
    expect(sectionHrefs(/^Marketplace/)).toEqual([
      '/marketplace',
      '/marketplace/swagger',
      '/marketplace/redoc',
    ]);
  });
});
