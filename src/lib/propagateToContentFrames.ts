import shellui, { type ShellUIMessage } from '@shellui/sdk';
import { addParentSettingsListener } from '@/lib/parentSettingsListener';
import {
  frameSettingsDelivery,
  getContentFrameAuthRules,
  settingsPayloadForDelivery,
} from '@/lib/contentFrameAuth';
import { isAdminContentFrame } from '@/lib/embed';
import { isAllowedParentOrigin } from '@/lib/parentOriginAllowlist';
import { isParentShellSettingsMessage } from '@/lib/parentOrigin';
import { getTrustedShellSettings } from '@/lib/trustedShellSettings';

const RELAY_GUARD = Symbol.for('shellui.admin.parentSettingsRelay');

/** Settings replies already delivered from the capture guard. The SDK listener must not send them again. */
const reroutedReplies = new WeakSet<MessageEvent>();

type RelayHandler = (event: MessageEvent) => void;

function relayGuardHost(): Record<symbol, RelayHandler | undefined> {
  return globalThis as unknown as Record<symbol, RelayHandler | undefined>;
}

/** Admin's own `storage` settings, handed to the Files app it embeds. */
let ownStorage: unknown = null;

function originOf(url: unknown): string | null {
  try {
    return typeof url === 'string' && url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}

/**
 * The Files app needs `storage.url`, which only admin knows when embedded in a dashboard.
 * Add it for the frame whose exact origin is admin's `storage.filesUrl`, never any other.
 */
function withFilesStorage(payload: ShellUIMessage['payload'], frameSrc: string) {
  const filesOrigin = originOf((ownStorage as { filesUrl?: unknown } | null)?.filesUrl);
  if (!filesOrigin || originOf(frameSrc) !== filesOrigin) return payload;
  const settings = (payload as { settings?: Record<string, unknown> } | undefined)?.settings;
  if (!settings) return payload;
  return { ...(payload as object), settings: { ...settings, storage: ownStorage } };
}

/**
 * The SDK relays a parent message to `message.to` after listeners run, using the
 * original payload. That list is shared with the event, so clearing it stops a
 * broadcast (`to` empty or containing `*`) from carrying `accessToken` through.
 * Addressed replies never reach this listener. The capture guard handles those.
 */
function stopParentSettingsRelay(message: ShellUIMessage): void {
  if (message.to && message.to.length > 0) {
    message.to.length = 0;
  }
}

type InboundShellMessage = {
  type: string;
  payload: ShellUIMessage['payload'];
  to?: string[];
};

function readInbound(data: unknown): InboundShellMessage | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (typeof record.type !== 'string' || !record.type.startsWith('SHELLUI_')) return null;
  if (record.to !== undefined && !Array.isArray(record.to)) return null;
  return {
    type: record.type,
    payload: record.payload as ShellUIMessage['payload'],
    to: record.to as string[] | undefined,
  };
}

/** Non-empty `to` without `*`: the SDK skips listeners and posts the payload to those frames. */
function isAddressedRelay(to: string[] | undefined): to is string[] {
  return Array.isArray(to) && to.length > 0 && !to.includes('*');
}

function carriesAuthToken(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const record = payload as Record<string, unknown>;
  if (typeof record.accessToken === 'string' && record.accessToken.length > 0) return true;
  const settings = record.settings;
  if (!settings || typeof settings !== 'object') return false;
  const token = (settings as Record<string, unknown>).accessToken;
  return typeof token === 'string' && token.length > 0;
}

function isSettingsReply(message: InboundShellMessage): boolean {
  if (message.type === 'SHELLUI_SETTINGS' || message.type === 'SHELLUI_SETTINGS_UPDATED') {
    return true;
  }
  return carriesAuthToken(message.payload);
}

/**
 * SDK 0.9.3 posts a parent `SHELLUI_SETTINGS` reply to `to: [nestedUuid]` without
 * running admin listeners, so `accessToken` reaches a custom administration iframe
 * that `contentFrameAuth` would have stripped. Capture runs before that relay.
 * Clearing `to` makes the reply a local broadcast: admin still applies it, and the
 * SDK has no child target left. Delivery goes through `forwardSettingsToContentFrames`.
 */
function onParentSettingsMessage(event: MessageEvent): void {
  if (!isParentShellSettingsMessage(event)) return;
  const message = readInbound(event.data);
  if (!message || !isAddressedRelay(message.to) || !isSettingsReply(message)) return;

  const to = message.to;
  const snapshot: ShellUIMessage = {
    type: message.type,
    payload: message.payload,
    to: [...to],
  };
  try {
    to.length = 0;
  } catch {
    event.stopImmediatePropagation();
  }
  if (!isAllowedParentOrigin(event.origin)) return;

  reroutedReplies.add(event);
  forwardSettingsToContentFrames(snapshot);
}

/**
 * Register the capture-phase guard. Call this before `shellui.init()`, which is
 * when the SDK starts listening. Safe to call again: the previous handler is replaced.
 */
export function installParentSettingsRelayGuard(): void {
  if (typeof window === 'undefined') return;
  const host = relayGuardHost();
  const previous = host[RELAY_GUARD];
  if (previous) window.removeEventListener('message', previous, true);
  const handler: RelayHandler = (event) => {
    onParentSettingsMessage(event);
  };
  host[RELAY_GUARD] = handler;
  window.addEventListener('message', handler, true);
}

/**
 * Re-broadcast shell settings to live ContentView iframes.
 * `accessToken` is kept only for same-origin admin frames and URLs marked
 * `safeForAuthToken`. Other frames receive settings with the token removed.
 * `ignoreMessages` frames that are not opted in are skipped, except a reply
 * addressed to that frame (appearance on the handshake, still without the token).
 */
export function forwardSettingsToContentFrames(message: ShellUIMessage): void {
  const addressed = new Set(message.to ?? []);
  stopParentSettingsRelay(message);
  if (!addressed.size) {
    const storage = (message.payload as { settings?: { storage?: unknown } } | undefined)?.settings
      ?.storage;
    if (storage) ownStorage = storage;
  }
  const registry = shellui.frameRegistry;
  if (!registry || typeof registry.getLiveIframes !== 'function') return;

  const pageHref = window.location.href;
  const rules = getContentFrameAuthRules();
  for (const [uuid, iframe] of registry.getLiveIframes()) {
    const frameSrc = iframe?.src?.trim() ?? '';
    if (!frameSrc) continue;
    const delivery = frameSettingsDelivery(frameSrc, rules, pageHref);
    // ignoreMessages frames are omitted from the fan-out. Answer a reply that
    // names this frame so its handshake can apply appearance, still without the token.
    const handshake = !delivery.forward && addressed.has(uuid);
    if (!delivery.forward && !handshake) continue;
    shellui.sendMessage({
      type: message.type,
      payload: withFilesStorage(
        settingsPayloadForDelivery(message.payload, delivery.includeAccessToken),
        frameSrc,
      ),
      to: [uuid],
    });
  }
}

/**
 * Admin chrome hosts nested apps via core ContentView (SDK `addIframe`).
 * Live settings from the parent shell arrive with an empty remaining `to` path, so the SDK
 * does not fan them out. Re-broadcast so nested frames get theme and language updates
 * without a full remount (a nested `SETTINGS_REQUESTED` is answered the same way).
 *
 * Content leaf frames skip this. They do not host ContentView.
 */
export function setupContentFrameMessagePropagation(): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  if (isAdminContentFrame()) return;
  installParentSettingsRelayGuard();
  ownStorage = getTrustedShellSettings()?.storage ?? ownStorage;

  const forward = (message: ShellUIMessage, event: MessageEvent) => {
    if (reroutedReplies.has(event)) return;
    forwardSettingsToContentFrames(message);
  };

  addParentSettingsListener(forward);
}
