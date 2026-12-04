import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ContentFrameAuthRule } from '@/lib/contentFrameAuth';

const addMessageListener = vi.fn();
const propagateMessage = vi.fn();
const sendMessage = vi.fn();
const getLiveIframes = vi.fn();

const SHELL_ORIGIN = 'https://shell.example';

vi.mock('@shellui/sdk', () => ({
  addMessageListener: (...args: unknown[]) => addMessageListener(...args),
  resolveParentTargetOrigin: () => SHELL_ORIGIN,
  default: {
    addMessageListener,
    propagateMessage,
    sendMessage,
    frameRegistry: {
      getLiveIframes,
    },
  },
}));

vi.mock('@/lib/embed', () => ({
  isAdminContentFrame: vi.fn(),
}));

function iframe(src: string): HTMLIFrameElement {
  return { src } as HTMLIFrameElement;
}

const settings = {
  accessToken: 'owner-token',
  user: { id: '1' },
  appearance: { mode: 'dark' },
};

const RULES: ContentFrameAuthRule[] = [
  { url: 'https://files.example/', safeForAuthToken: true },
  { url: 'https://id.example/api/docs/', safeForAuthToken: true, ignoreMessages: true },
  { url: 'https://id.example/api/docs/redoc/', ignoreMessages: true },
  { url: 'https://billing.example/', safeForAuthToken: true },
];

type Forward = (message: unknown, event: Partial<MessageEvent>) => void;

/** Event as the SDK passes it for a message sent by the shell (the parent window). */
function parentEvent(): Partial<MessageEvent> {
  return { source: window.parent, origin: SHELL_ORIGIN };
}

describe('setupContentFrameMessagePropagation', () => {
  beforeEach(() => {
    vi.resetModules();
    addMessageListener.mockReset();
    propagateMessage.mockReset();
    sendMessage.mockReset();
    getLiveIframes.mockReset();
    vi.stubEnv('VITE_SHELL_PARENT_ORIGINS', SHELL_ORIGIN);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  async function forwardInChrome(message: {
    type: string;
    payload: unknown;
    to?: string[];
  }): Promise<void> {
    const { setContentFrameAuthRules } = await import('@/lib/contentFrameAuth');
    setContentFrameAuthRules(RULES);
    const { isAdminContentFrame } = await import('@/lib/embed');
    vi.mocked(isAdminContentFrame).mockReturnValue(false);
    vi.stubGlobal('parent', { location: { origin: SHELL_ORIGIN } });

    const { setupContentFrameMessagePropagation } = await import('./propagateToContentFrames');
    setupContentFrameMessagePropagation();
    const forward = addMessageListener.mock.calls[0][1] as Forward;
    forward(message, parentEvent());
  }

  it('registers settings listeners in chrome mode and forwards via sendMessage', async () => {
    getLiveIframes.mockReturnValue([['admin', iframe(`${window.location.origin}/#/users`)]]);
    await forwardInChrome({
      type: 'SHELLUI_SETTINGS',
      payload: { settings: { appearance: { mode: 'dark' } } },
    });

    expect(addMessageListener).toHaveBeenCalledTimes(2);
    expect(addMessageListener).toHaveBeenCalledWith('SHELLUI_SETTINGS', expect.any(Function));
    expect(addMessageListener).toHaveBeenCalledWith(
      'SHELLUI_SETTINGS_UPDATED',
      expect.any(Function),
    );
    expect(propagateMessage).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'SHELLUI_SETTINGS',
      payload: { settings: { appearance: { mode: 'dark' } } },
      to: ['admin'],
    });
  });

  it('strips accessToken except for same-origin admin, files, Swagger, and safeForAuthToken URLs', async () => {
    getLiveIframes.mockReturnValue([
      ['admin', iframe(`${window.location.origin}/#/users`)],
      ['files', iframe('https://files.example/company')],
      ['swagger', iframe('https://id.example/api/docs/')],
      ['redoc', iframe('https://id.example/api/docs/redoc/')],
      ['billing', iframe('https://billing.example/#/')],
      ['custom', iframe('https://custom.example/#/')],
    ]);
    const payload = { settings: { ...settings } };
    const message = { type: 'SHELLUI_SETTINGS', payload, to: ['custom', 'redoc'] };
    await forwardInChrome(message);

    expect(message.to).toEqual([]);
    expect(payload.settings.accessToken).toBe('owner-token');
    expect(propagateMessage).not.toHaveBeenCalled();

    const sent = sendMessage.mock.calls.map(
      (call) =>
        call[0] as {
          to: string[];
          payload: { settings: { accessToken: string | null; appearance: { mode: string } } };
        },
    );
    const byUuid = Object.fromEntries(sent.map((entry) => [entry.to[0], entry.payload.settings]));

    expect(byUuid.admin.accessToken).toBe('owner-token');
    expect(byUuid.files.accessToken).toBe('owner-token');
    expect(byUuid.swagger.accessToken).toBe('owner-token');
    expect(byUuid.billing.accessToken).toBe('owner-token');
    expect(byUuid.custom.accessToken).toBeNull();
    expect(byUuid.custom.appearance).toEqual({ mode: 'dark' });
    expect(byUuid.redoc.accessToken).toBeNull();
    expect(sent.map((entry) => entry.to[0]).sort()).toEqual([
      'admin',
      'billing',
      'custom',
      'files',
      'redoc',
      'swagger',
    ]);
  });

  it('gives the Files frame (exact storage.filesUrl origin) admin storage settings', async () => {
    const storage = { url: 'https://storage.example', filesUrl: 'https://files.example/' };
    getLiveIframes.mockReturnValue([]);
    await forwardInChrome({ type: 'SHELLUI_SETTINGS', payload: { settings: { storage } } });
    getLiveIframes.mockReturnValue([
      ['files', iframe('https://files.example/company')],
      ['lookalike', iframe('https://files.example.evil/')],
      ['custom', iframe('https://custom.example/#/')],
    ]);
    const forward = addMessageListener.mock.calls[0][1] as Forward;
    forward(
      { type: 'SHELLUI_SETTINGS', payload: { settings: { ...settings } }, to: ['files'] },
      parentEvent(),
    );

    const byUuid = Object.fromEntries(
      sendMessage.mock.calls.map((call) => [call[0].to[0], call[0].payload.settings.storage]),
    );
    expect(byUuid.files).toEqual(storage);
    expect(byUuid.lookalike).toBeUndefined();
    expect(byUuid.custom).toBeUndefined();
  });

  it('does not fan settings out to ReDoc unless the reply is addressed to that frame', async () => {
    getLiveIframes.mockReturnValue([['redoc', iframe('https://id.example/api/docs/redoc/')]]);
    await forwardInChrome({
      type: 'SHELLUI_SETTINGS_UPDATED',
      payload: { settings },
    });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('forwards logout (user null) without restoring a stripped token', async () => {
    getLiveIframes.mockReturnValue([
      ['admin', iframe(`${window.location.origin}/#/`)],
      ['custom', iframe('https://custom.example/')],
    ]);
    await forwardInChrome({
      type: 'SHELLUI_SETTINGS_UPDATED',
      payload: { settings: { user: null, accessToken: null, appearance: { mode: 'light' } } },
    });
    const payloads = sendMessage.mock.calls.map(
      (call) =>
        (
          call[0] as {
            payload: { settings: { user: null; accessToken: null } };
          }
        ).payload.settings,
    );
    expect(payloads).toEqual([
      { user: null, accessToken: null, appearance: { mode: 'light' } },
      { user: null, accessToken: null, appearance: { mode: 'light' } },
    ]);
  });

  it('ignores settings sent by a child frame', async () => {
    getLiveIframes.mockReturnValue([['admin', iframe(`${window.location.origin}/#/users`)]]);
    await forwardInChrome({ type: 'SHELLUI_SETTINGS', payload: { settings } });
    sendMessage.mockReset();
    const forward = addMessageListener.mock.calls[0][1] as Forward;
    forward(
      { type: 'SHELLUI_SETTINGS', payload: { settings } },
      { source: {} as MessageEventSource, origin: SHELL_ORIGIN },
    );
    forward(
      { type: 'SHELLUI_SETTINGS', payload: { settings } },
      { source: window.parent, origin: 'https://child.example' },
    );
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('does nothing in content (nested same-origin) frames', async () => {
    const { isAdminContentFrame } = await import('@/lib/embed');
    vi.mocked(isAdminContentFrame).mockReturnValue(true);
    vi.stubGlobal('parent', { location: { origin: window.location.origin } });

    const { setupContentFrameMessagePropagation } = await import('./propagateToContentFrames');
    setupContentFrameMessagePropagation();

    expect(addMessageListener).not.toHaveBeenCalled();
  });

  it('does nothing when not embedded (top-level window)', async () => {
    const { isAdminContentFrame } = await import('@/lib/embed');
    vi.mocked(isAdminContentFrame).mockReturnValue(false);

    const { setupContentFrameMessagePropagation } = await import('./propagateToContentFrames');
    setupContentFrameMessagePropagation();

    expect(addMessageListener).not.toHaveBeenCalled();
  });
});
