import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ShellUIMessage } from '@shellui/sdk';

const { SHELL_ORIGIN } = vi.hoisted(() => ({
  SHELL_ORIGIN: 'https://shell.example',
}));
const TOKEN = 'relay-session-token';

// Real SDK 0.9.3 registry. Its window listener posts `to: [nestedUuid]` straight
// to that iframe unless the capture guard clears `to` first.
vi.mock('@shellui/sdk', async () => {
  const { FrameRegistry } =
    await import('../../node_modules/@shellui/sdk/dist/utils/frameRegistry.js');
  const { MessageListenerRegistry } =
    await import('../../node_modules/@shellui/sdk/dist/utils/messageListenerRegistry.js');
  const { MessageSecurityPolicy } =
    await import('../../node_modules/@shellui/sdk/dist/utils/messageSecurity.js');
  const frameRegistry = new FrameRegistry();
  const registry = new MessageListenerRegistry(frameRegistry, new MessageSecurityPolicy());
  return {
    default: {
      frameRegistry,
      messageListenerRegistry: registry,
      sendMessage: (message: ShellUIMessage) => registry.sendMessage(message),
    },
    addMessageListener: (
      type: string,
      listener: (message: ShellUIMessage, event: MessageEvent) => void,
    ) => registry.addMessageListener(type, listener),
    resolveParentTargetOrigin: () => SHELL_ORIGIN,
  };
});

import shellui from '@shellui/sdk';
import { setContentFrameAuthRules } from '@/lib/contentFrameAuth';
import {
  installParentSettingsRelayGuard,
  setupContentFrameMessagePropagation,
} from '@/lib/propagateToContentFrames';

type TrackedFrame = {
  uuid: string;
  messages: unknown[];
  iframe: HTMLIFrameElement;
};

function trackFrame(src: string): TrackedFrame {
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  const win = iframe.contentWindow;
  if (!win) throw new Error('iframe has no contentWindow');
  const messages: unknown[] = [];
  Object.defineProperty(win, 'postMessage', {
    configurable: true,
    writable: true,
    value: (data: unknown) => {
      messages.push(data);
    },
  });
  Object.defineProperty(iframe, 'src', {
    configurable: true,
    get: () => src,
  });
  const uuid = shellui.frameRegistry.addIframe(iframe);
  shellui.frameRegistry.markLive(uuid);
  return { uuid, messages, iframe };
}

function tokenOf(message: unknown): unknown {
  const payload = (message as { payload?: { settings?: { accessToken?: unknown } } }).payload;
  return payload?.settings?.accessToken;
}

function dispatch(data: { type: string; payload: unknown; to: string[] }) {
  window.dispatchEvent(
    new MessageEvent('message', {
      data,
      origin: SHELL_ORIGIN,
      source: window.parent,
    }),
  );
}

describe('addressed parent settings relay', () => {
  const frames: TrackedFrame[] = [];

  afterEach(() => {
    shellui.messageListenerRegistry.teardownGlobalListener();
    for (const frame of frames) {
      shellui.frameRegistry.removeIframe(frame.uuid);
      frame.iframe.remove();
    }
    frames.length = 0;
    setContentFrameAuthRules([]);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('registers the capture guard before the SDK starts listening', () => {
    const source = readFileSync(path.resolve(__dirname, '../main.tsx'), 'utf8');
    const guardAt = source.indexOf('installParentSettingsRelayGuard()');
    const initAt = source.indexOf('await shellui.init()');
    expect(guardAt).toBeGreaterThan(-1);
    expect(initAt).toBeGreaterThan(guardAt);
  });

  it('does not deliver accessToken to an unflagged custom item addressed by the parent', () => {
    vi.stubEnv('VITE_SHELL_PARENT_ORIGINS', SHELL_ORIGIN);
    vi.stubGlobal('parent', {
      location: { origin: SHELL_ORIGIN },
      postMessage: () => {},
    });
    // The leak exists only while this window is embedded. A top-level window runs every listener.
    expect(window.parent).not.toBe(window);

    setContentFrameAuthRules([
      { url: 'https://notes.example/', safeForAuthToken: false },
      { url: 'https://billing.example/', safeForAuthToken: true },
      // Shell-origin administration items are stored with this flag.
      { url: 'https://shell.example/playground/', safeForAuthToken: true },
    ]);

    const notes = trackFrame('https://notes.example/app');
    const billing = trackFrame('https://billing.example/#/');
    const shellPage = trackFrame('https://shell.example/playground/#/home');
    const admin = trackFrame(`${window.location.origin}/#/users`);
    frames.push(notes, billing, shellPage, admin);

    installParentSettingsRelayGuard();
    shellui.messageListenerRegistry.setupGlobalListener();
    setupContentFrameMessagePropagation();

    const toNotes = {
      type: 'SHELLUI_SETTINGS',
      payload: {
        settings: {
          accessToken: TOKEN,
          user: { id: '1' },
          appearance: { mode: 'dark' },
        },
      },
      to: [notes.uuid],
    };
    dispatch(toNotes);
    expect(toNotes.to).toEqual([]);

    const toBilling = {
      type: 'SHELLUI_SETTINGS',
      payload: {
        settings: {
          accessToken: TOKEN,
          user: { id: '1' },
          appearance: { mode: 'dark' },
        },
      },
      to: [billing.uuid],
    };
    dispatch(toBilling);

    expect(JSON.stringify(notes.messages)).not.toContain(TOKEN);
    expect(notes.messages.map(tokenOf)).toEqual([null, null]);
    expect(
      (notes.messages[0] as { payload: { settings: { appearance: { mode: string } } } }).payload
        .settings.appearance,
    ).toEqual({ mode: 'dark' });

    expect(billing.messages.map(tokenOf)).toEqual([TOKEN, TOKEN]);
    expect(shellPage.messages.map(tokenOf)).toEqual([TOKEN, TOKEN]);
    expect(admin.messages.map(tokenOf)).toEqual([TOKEN, TOKEN]);
  });
});
