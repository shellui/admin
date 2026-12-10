import { describe, expect, it } from 'vitest';
import { isShellOriginAppUrl } from '@/lib/shellOriginApp';

const SHELL = 'https://dashboard.example';

describe('isShellOriginAppUrl', () => {
  it('accepts a page on the exact shell origin', () => {
    expect(isShellOriginAppUrl('https://dashboard.example/app/emails', SHELL)).toBe(true);
    expect(isShellOriginAppUrl('https://dashboard.example/', SHELL)).toBe(true);
  });

  it('refuses another origin, scheme, port or subdomain', () => {
    expect(isShellOriginAppUrl('https://notes.example/', SHELL)).toBe(false);
    expect(isShellOriginAppUrl('http://dashboard.example/app/emails', SHELL)).toBe(false);
    expect(isShellOriginAppUrl('https://dashboard.example:8443/app', SHELL)).toBe(false);
    expect(isShellOriginAppUrl('https://evil.dashboard.example/app', SHELL)).toBe(false);
    expect(isShellOriginAppUrl('https://dashboard.example.evil/app', SHELL)).toBe(false);
  });

  it('refuses when the shell origin is unknown or the url is not http', () => {
    expect(isShellOriginAppUrl('https://dashboard.example/app', null)).toBe(false);
    expect(isShellOriginAppUrl('/app/emails', SHELL)).toBe(false);
    expect(isShellOriginAppUrl('javascript:alert(1)', SHELL)).toBe(false);
  });
});
