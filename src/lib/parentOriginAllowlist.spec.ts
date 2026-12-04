import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isAllowedParentOrigin,
  loadRuntimeParentOrigins,
  resetRuntimeParentOrigins,
  setRuntimeParentOrigins,
} from './parentOriginAllowlist';

const prod = { dev: false };

afterEach(() => {
  resetRuntimeParentOrigins();
  vi.unstubAllGlobals();
});

describe('isAllowedParentOrigin', () => {
  it('allows the official dashboard and configured origins, and loopback only in dev', () => {
    expect(isAllowedParentOrigin('https://dashboard.shellui.com', prod)).toBe(true);
    expect(isAllowedParentOrigin('https://dashboard.shellui.com/', prod)).toBe(true);
    expect(isAllowedParentOrigin('https://evil.example', prod)).toBe(false);
    expect(isAllowedParentOrigin(null, prod)).toBe(false);
    expect(isAllowedParentOrigin('http://localhost:5173', prod)).toBe(false);
    expect(isAllowedParentOrigin('http://localhost:5173', { dev: true })).toBe(true);
    expect(isAllowedParentOrigin('http://127.0.0.1:4000', { dev: true })).toBe(true);
    expect(
      isAllowedParentOrigin('https://shell.example', {
        dev: false,
        extra: 'https://shell.example',
      }),
    ).toBe(true);
  });

  it('rejects lookalike hosts and an http downgrade of the official dashboard', () => {
    expect(isAllowedParentOrigin('https://dashboard.shellui.com.evil.com', prod)).toBe(false);
    expect(isAllowedParentOrigin('https://evildashboard.shellui.com', prod)).toBe(false);
    expect(isAllowedParentOrigin('http://dashboard.shellui.com', prod)).toBe(false);
    expect(isAllowedParentOrigin('https://dashboard.shellui.com', prod)).toBe(true);
  });

  it('matches an IPv4-mapped IPv6 origin as IPv4', () => {
    setRuntimeParentOrigins(['https://[::ffff:192.0.2.1]:8443']);
    expect(isAllowedParentOrigin('https://192.0.2.1:8443', prod)).toBe(true);
    expect(isAllowedParentOrigin('https://[::ffff:192.0.2.1]:8443', prod)).toBe(true);
    expect(isAllowedParentOrigin('https://[::ffff:c000:201]:8443', prod)).toBe(true);
    expect(
      isAllowedParentOrigin('https://[0000:0000:0000:0000:0000:ffff:192.0.2.1]:8443', prod),
    ).toBe(true);
    expect(isAllowedParentOrigin('https://[::ffff:999.0.0.1]', prod)).toBe(false);
    expect(isAllowedParentOrigin('http://[::ffff:127.0.0.1]:5173', { dev: true })).toBe(true);
  });

  it('rejects every http origin outside dev, including listed and mapped ones', () => {
    setRuntimeParentOrigins([
      'http://shell.internal:3000',
      'http://192.0.2.1:8080',
      'http://localhost:5173',
      'http://[::ffff:10.0.0.1]:8080',
    ]);
    expect(isAllowedParentOrigin('http://shell.internal:3000', prod)).toBe(false);
    expect(isAllowedParentOrigin('http://192.0.2.1:8080', prod)).toBe(false);
    expect(isAllowedParentOrigin('http://localhost:5173', prod)).toBe(false);
    expect(isAllowedParentOrigin('http://[::ffff:10.0.0.1]:8080', prod)).toBe(false);
    expect(isAllowedParentOrigin('http://10.0.0.1:8080', prod)).toBe(false);

    const dev = { dev: true };
    expect(isAllowedParentOrigin('http://shell.internal:3000', dev)).toBe(true);
    expect(isAllowedParentOrigin('http://192.0.2.1:8080', dev)).toBe(true);
    expect(isAllowedParentOrigin('http://localhost:5173', dev)).toBe(true);
    expect(isAllowedParentOrigin('http://[::ffff:10.0.0.1]:8080', dev)).toBe(true);
  });

  it('allows a listed https IPv6 origin and keeps http IPv6 off outside dev', () => {
    setRuntimeParentOrigins(['https://[2001:db8::1]:8443']);
    expect(isAllowedParentOrigin('https://[2001:db8::1]:8443', prod)).toBe(true);
    resetRuntimeParentOrigins();
    setRuntimeParentOrigins(['http://[2001:db8::1]:8443']);
    expect(isAllowedParentOrigin('http://[2001:db8::1]:8443', prod)).toBe(false);
    expect(isAllowedParentOrigin('http://[::1]:5173', prod)).toBe(false);
    expect(isAllowedParentOrigin('http://[::1]:5173', { dev: true })).toBe(true);
  });

  it('adds exact origins published with the image', () => {
    setRuntimeParentOrigins(['https://region.example/', 'javascript:alert(1)', 1]);
    expect(isAllowedParentOrigin('https://region.example', prod)).toBe(true);
    expect(isAllowedParentOrigin('https://evil.example', prod)).toBe(false);
  });

  it('ignores a missing runtime file', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));
    await loadRuntimeParentOrigins();
    expect(isAllowedParentOrigin('https://evil.example', prod)).toBe(false);
  });

  it('loads runtime origins from JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify(['https://region.example']), { status: 200 }),
        ),
    );
    await loadRuntimeParentOrigins();
    expect(isAllowedParentOrigin('https://region.example', prod)).toBe(true);
  });
});
