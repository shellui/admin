import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  listeners: [] as { type: string; fn: (message: unknown, event: unknown) => void }[],
}));

vi.mock('@shellui/sdk', async () => {
  const actual = await import('../../node_modules/@shellui/sdk/dist/utils/messageSecurity.js');
  return {
    resolveParentTargetOrigin: actual.resolveParentTargetOrigin,
    addMessageListener: (type: string, fn: (message: unknown, event: unknown) => void) => {
      const entry = { type, fn };
      sdk.listeners.push(entry);
      return () => {
        const index = sdk.listeners.indexOf(entry);
        if (index >= 0) sdk.listeners.splice(index, 1);
      };
    },
  };
});

import { expectedParentOrigin } from './parentOrigin';
import { resetRuntimeParentOrigins } from './parentOriginAllowlist';
import { addParentSettingsListener } from './parentSettingsListener';
import { getTrustedShellSettings } from './trustedShellSettings';
import { isTrustedParentFrame, isTrustedParentSettingsMessage } from './trustedParentFrame';

const ADMIN = 'https://admin.shellui.com';
const DASHBOARD = 'https://dashboard.shellui.com';
const EVIL = 'https://evil.example';
const LOOPBACK = 'http://localhost:5173';
const prod = { dev: false };

type AncestorOrigins = readonly string[] | null;

function ancestorList(origins: readonly string[]) {
  return [...origins];
}

function crossOriginParent(): object {
  const parent: { location?: Location } = {};
  Object.defineProperty(parent, 'location', {
    configurable: true,
    get() {
      throw new DOMException('Blocked a frame from accessing a cross-origin frame.');
    },
  });
  return parent;
}

function installWindow(options: {
  origin: string;
  parent: object;
  top: object;
  ancestorOrigins: AncestorOrigins;
}) {
  const location: { origin: string; ancestorOrigins?: string[] } = { origin: options.origin };
  if (options.ancestorOrigins) location.ancestorOrigins = ancestorList(options.ancestorOrigins);
  const frame = {
    parent: options.parent,
    top: options.top,
    location,
    self: undefined as object | undefined,
  };
  frame.self = frame;
  vi.stubGlobal('window', frame);
  return frame;
}

/** Outer admin chrome. Its parent is the shell, and that window is `top`. */
function installOuterFrame(parentOrigin: string) {
  const parent = crossOriginParent();
  installWindow({ origin: ADMIN, parent, top: parent, ancestorOrigins: null });
  vi.stubGlobal('document', {
    referrer: 'https://spoof.example/ignored',
    location: { ancestorOrigins: ancestorList([parentOrigin]) },
  });
  return parent;
}

/** Inner admin content frame. The chrome parent is this origin, and `top` is the shell. */
function installNestedContentFrame(ancestorOrigins: AncestorOrigins, origin = ADMIN) {
  const parent = { location: { origin } };
  const top = {};
  installWindow({ origin, parent, top, ancestorOrigins });
  vi.stubGlobal('document', { referrer: '', location: {} });
  return parent;
}

/** Same-origin page framing admin directly, with no shell window above the parent. */
function installDirectSameOriginFrame(ancestorOrigins: AncestorOrigins) {
  const parent = { location: { origin: ADMIN } };
  installWindow({ origin: ADMIN, parent, top: parent, ancestorOrigins });
  vi.stubGlobal('document', { referrer: '', location: {} });
  return parent;
}

function emit(type: string, event: unknown, payload: unknown = {}) {
  for (const entry of [...sdk.listeners]) {
    if (entry.type === type) entry.fn({ type, payload }, event);
  }
}

const settingsPayload = { settings: { appearance: { mode: 'dark' } } };

afterEach(() => {
  sdk.listeners.splice(0);
  resetRuntimeParentOrigins();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('production parent trust', () => {
  it('allows a nested content frame under the dashboard', () => {
    const parent = installNestedContentFrame([ADMIN, DASHBOARD]);
    expect(window.parent).not.toBe(window.top);
    expect(expectedParentOrigin()).toBe(ADMIN);
    expect(isTrustedParentFrame(prod)).toBe(true);
    expect(
      isTrustedParentSettingsMessage({ source: parent, origin: ADMIN } as MessageEvent, prod),
    ).toBe(true);
  });

  it('allows a nested content frame when ancestorOrigins is missing', () => {
    const parent = installNestedContentFrame(null);
    expect(expectedParentOrigin()).toBe(ADMIN);
    expect(isTrustedParentFrame(prod)).toBe(true);
    expect(
      isTrustedParentSettingsMessage({ source: parent, origin: ADMIN } as MessageEvent, prod),
    ).toBe(true);
  });

  it('rejects a nested content frame whose shell ancestor is not allowlisted', () => {
    const parent = installNestedContentFrame([ADMIN, EVIL]);
    expect(expectedParentOrigin()).toBe(ADMIN);
    expect(isTrustedParentFrame(prod)).toBe(false);
    expect(
      isTrustedParentSettingsMessage({ source: parent, origin: ADMIN } as MessageEvent, prod),
    ).toBe(false);
  });

  it('rejects a nested content frame when the ancestor list has no shell host', () => {
    installNestedContentFrame([ADMIN]);
    expect(isTrustedParentFrame(prod)).toBe(false);
  });

  it('rejects a nested content frame when the immediate ancestor is not this origin', () => {
    installNestedContentFrame([EVIL, DASHBOARD]);
    expect(isTrustedParentFrame(prod)).toBe(false);
  });

  it('rejects an outer frame whose parent is not allowlisted', () => {
    const parent = installOuterFrame(EVIL);
    expect(window.parent).toBe(window.top);
    expect(expectedParentOrigin()).toBe(EVIL);
    expect(isTrustedParentFrame(prod)).toBe(false);
    expect(
      isTrustedParentSettingsMessage({ source: parent, origin: EVIL } as MessageEvent, prod),
    ).toBe(false);
  });

  it('allows an outer frame embedded in the dashboard', () => {
    const parent = installOuterFrame(DASHBOARD);
    expect(window.parent).toBe(window.top);
    expect(expectedParentOrigin()).toBe(DASHBOARD);
    expect(isTrustedParentFrame(prod)).toBe(true);
    expect(
      isTrustedParentSettingsMessage({ source: parent, origin: DASHBOARD } as MessageEvent, prod),
    ).toBe(true);
  });

  it('rejects same-origin framing whose parent is the top window', () => {
    const parent = installDirectSameOriginFrame([ADMIN, DASHBOARD]);
    expect(window.parent).toBe(window.top);
    expect(isTrustedParentFrame(prod)).toBe(false);
    expect(
      isTrustedParentSettingsMessage({ source: parent, origin: ADMIN } as MessageEvent, prod),
    ).toBe(false);
  });

  it('rejects direct same-origin framing when ancestorOrigins is missing', () => {
    installDirectSameOriginFrame(null);
    expect(window.parent).toBe(window.top);
    expect(isTrustedParentFrame(prod)).toBe(false);
  });

  it('rejects a loopback shell ancestor in production and allows it in dev', () => {
    installNestedContentFrame([LOOPBACK, LOOPBACK], LOOPBACK);
    expect(isTrustedParentFrame(prod)).toBe(false);
    expect(isTrustedParentFrame({ dev: true })).toBe(true);
  });

  it('gates bootstrap on isTrustedParentFrame', () => {
    const source = readFileSync(path.resolve(__dirname, '../main.tsx'), 'utf8');
    expect(source).toContain('isTrustedParentFrame()');
    expect(source).not.toContain('isAllowedParentOrigin(expectedParentOrigin())');
  });
});

describe('parent settings listener in production', () => {
  beforeEach(() => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_SHELL_PARENT_ORIGINS', '');
  });

  function listen() {
    const handler = vi.fn();
    addParentSettingsListener(handler);
    return handler;
  }

  it('delivers settings to a nested content frame under the dashboard', () => {
    const parent = installNestedContentFrame([ADMIN, DASHBOARD]);
    const handler = listen();
    emit('SHELLUI_SETTINGS', { source: {}, origin: ADMIN }, settingsPayload);
    emit('SHELLUI_SETTINGS', { source: parent, origin: EVIL }, settingsPayload);
    expect(handler).not.toHaveBeenCalled();

    emit('SHELLUI_SETTINGS', { source: parent, origin: ADMIN }, settingsPayload);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(getTrustedShellSettings()).toMatchObject({ appearance: { mode: 'dark' } });
  });

  it('delivers settings when ancestorOrigins is missing', () => {
    const parent = installNestedContentFrame(null);
    const handler = listen();
    emit('SHELLUI_SETTINGS_UPDATED', { source: parent, origin: ADMIN }, settingsPayload);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('drops settings when the shell ancestor is not allowlisted', () => {
    const parent = installNestedContentFrame([ADMIN, EVIL]);
    const before = getTrustedShellSettings();
    const handler = listen();
    emit('SHELLUI_SETTINGS', { source: parent, origin: ADMIN }, settingsPayload);
    expect(handler).not.toHaveBeenCalled();
    expect(getTrustedShellSettings()).toEqual(before);
  });

  it('drops settings for an outer frame whose parent is not allowlisted', () => {
    const parent = installOuterFrame(EVIL);
    const before = getTrustedShellSettings();
    const handler = listen();
    emit('SHELLUI_SETTINGS', { source: parent, origin: EVIL }, settingsPayload);
    expect(handler).not.toHaveBeenCalled();
    expect(getTrustedShellSettings()).toEqual(before);
  });

  it('delivers settings to an outer frame embedded in the dashboard', () => {
    const parent = installOuterFrame(DASHBOARD);
    const handler = listen();
    emit('SHELLUI_SETTINGS', { source: parent, origin: DASHBOARD }, settingsPayload);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(getTrustedShellSettings()).toMatchObject({ appearance: { mode: 'dark' } });
  });

  it('drops settings when the same-origin parent is the top window', () => {
    const parent = installDirectSameOriginFrame([ADMIN]);
    const handler = listen();
    emit('SHELLUI_SETTINGS', { source: parent, origin: ADMIN }, settingsPayload);
    expect(handler).not.toHaveBeenCalled();
  });

  it('drops settings when the shell ancestor is loopback', () => {
    const parent = installNestedContentFrame([LOOPBACK, LOOPBACK], LOOPBACK);
    const handler = listen();
    emit('SHELLUI_SETTINGS', { source: parent, origin: LOOPBACK }, settingsPayload);
    expect(handler).not.toHaveBeenCalled();
  });
});
