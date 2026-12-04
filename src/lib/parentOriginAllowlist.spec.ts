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
