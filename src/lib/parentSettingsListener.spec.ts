import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  listeners: [] as { type: string; fn: (message: unknown, event: unknown) => void }[],
  origin: 'https://shell.example' as string | null,
}));

vi.mock('@shellui/sdk', () => ({
  addMessageListener: (type: string, fn: (message: unknown, event: unknown) => void) => {
    const entry = { type, fn };
    sdk.listeners.push(entry);
    return () => {
      const index = sdk.listeners.indexOf(entry);
      if (index >= 0) sdk.listeners.splice(index, 1);
    };
  },
  resolveParentTargetOrigin: () => sdk.origin,
}));

import { isEmbeddedInShell } from './embed';
import { readExplicitAuthBackendBaseUrl } from './backendUrl';
import { addParentSettingsListener } from './parentSettingsListener';
import { getTrustedShellSettings, snapshotTrustedShellSettings } from './trustedShellSettings';

function emit(type: string, event: unknown, payload: unknown = {}) {
  for (const entry of [...sdk.listeners]) {
    if (entry.type === type) entry.fn({ type, payload }, event);
  }
}

beforeEach(() => {
  vi.stubEnv('VITE_SHELL_PARENT_ORIGINS', 'https://shell.example');
});

afterEach(() => {
  sdk.listeners.splice(0);
  sdk.origin = 'https://shell.example';
  vi.unstubAllEnvs();
});

describe('addParentSettingsListener', () => {
  it('subscribes to both settings events and unsubscribes both', () => {
    const off = addParentSettingsListener(vi.fn());
    expect(sdk.listeners.map((l) => l.type).sort()).toEqual([
      'SHELLUI_SETTINGS',
      'SHELLUI_SETTINGS_UPDATED',
    ]);
    off();
    expect(sdk.listeners).toHaveLength(0);
  });

  it.each(['SHELLUI_SETTINGS', 'SHELLUI_SETTINGS_UPDATED'])(
    'runs the handler for the parent on %s only',
    (type) => {
      const handler = vi.fn();
      addParentSettingsListener(handler);
      emit(type, { source: {}, origin: 'https://shell.example' });
      emit(type, { source: window.parent, origin: 'https://child.example' });
      emit(type, undefined);
      expect(handler).not.toHaveBeenCalled();

      emit(type, { source: window.parent, origin: 'https://shell.example' });
      expect(handler).toHaveBeenCalledTimes(1);
    },
  );

  it('fails closed when the parent origin is unknown', () => {
    sdk.origin = null;
    const handler = vi.fn();
    addParentSettingsListener(handler);
    emit('SHELLUI_SETTINGS', { source: window.parent, origin: 'https://shell.example' });
    emit('SHELLUI_SETTINGS', { source: window.parent, origin: 'null' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('leaves the token and service URLs unchanged when the parent origin is not on the allowlist', () => {
    const topDescriptor = Object.getOwnPropertyDescriptor(window, 'top');
    Object.defineProperty(window, 'top', {
      configurable: true,
      get: () => ({}) as Window,
    });
    expect(isEmbeddedInShell()).toBe(true);

    const trusted = {
      accessToken: 'real-token',
      authBackendBaseUrl: 'https://identity.example',
      storage: { url: 'https://storage.example', filesUrl: 'https://files.example' },
      hosting: { url: 'https://hosting.example' },
      email: { url: 'https://email.example' },
      marketplace: { apiUrl: 'https://marketplace.example' },
      aiService: { url: 'https://ai.example' },
    };
    snapshotTrustedShellSettings(trusted);
    sdk.origin = 'https://evil.example';
    const handler = vi.fn();
    addParentSettingsListener(handler);
    emit(
      'SHELLUI_SETTINGS',
      { source: window.parent, origin: 'https://evil.example' },
      {
        settings: {
          accessToken: 'attacker-token',
          authBackendBaseUrl: 'https://evil.example',
          storage: { url: 'https://evil.example/storage', filesUrl: 'https://evil.example/files' },
          hosting: { url: 'https://evil.example/hosting' },
          email: { url: 'https://evil.example/email' },
          marketplace: { apiUrl: 'https://evil.example/market' },
          aiService: { url: 'https://evil.example/ai' },
        },
      },
    );

    expect(handler).not.toHaveBeenCalled();
    expect(getTrustedShellSettings()).toEqual(trusted);
    expect(readExplicitAuthBackendBaseUrl()).toBe('https://identity.example');

    if (topDescriptor) Object.defineProperty(window, 'top', topDescriptor);
  });
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.spec\.tsx?$/.test(name) ? [full] : [];
  });
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('settings listeners go through the shared helper', () => {
  it('no source file outside the helper subscribes to SHELLUI_SETTINGS or SHELLUI_SETTINGS_UPDATED', () => {
    const helper = path.resolve(__dirname, 'parentSettingsListener.ts');
    const offenders = sourceFiles(path.resolve(__dirname, '..'))
      .filter((file) => file !== helper)
      .filter((file) => {
        const code = stripComments(readFileSync(file, 'utf8'));
        const names = /['"`]SHELLUI_SETTINGS(_UPDATED)?['"`]/.test(code);
        const listens = /addMessageListener/.test(code);
        return names && listens;
      })
      .map((file) => path.relative(path.resolve(__dirname, '../..'), file));
    expect(offenders).toEqual([]);
  });

  it('would catch a direct subscription (the scan itself works)', () => {
    const bad = stripComments(`shellui.addMessageListener('SHELLUI_SETTINGS', apply);`);
    expect(
      /['"`]SHELLUI_SETTINGS(_UPDATED)?['"`]/.test(bad) && /addMessageListener/.test(bad),
    ).toBe(true);
    const commentOnly = stripComments(`// addMessageListener('SHELLUI_SETTINGS')`);
    expect(/addMessageListener/.test(commentOnly)).toBe(false);
  });
});
