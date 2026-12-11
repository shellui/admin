import { addMessageListener } from '@shellui/sdk';
import type { Settings, ShellUIMessage } from '@shellui/sdk';
import { applyTrustedShellSettings } from '@/lib/trustedShellSettings';
import { isTrustedParentSettingsMessage } from '@/lib/trustedParentFrame';

export const SETTINGS_MESSAGE_TYPES = ['SHELLUI_SETTINGS', 'SHELLUI_SETTINGS_UPDATED'] as const;

export type ParentSettingsHandler = (message: ShellUIMessage, event: MessageEvent) => void;

/**
 * The only way admin subscribes to `SHELLUI_SETTINGS` and `SHELLUI_SETTINGS_UPDATED`.
 * The handler runs only for a message from `window.parent` when that parent is
 * trusted: an allowlisted shell for the admin chrome, or the same-origin chrome
 * for a nested content frame. A nested app or another site cannot change URLs,
 * tokens, theme, or the origin allowlist. Returns one cleanup function for both
 * subscriptions.
 */
export function addParentSettingsListener(handler: ParentSettingsHandler): () => void {
  const guarded: ParentSettingsHandler = (message, event) => {
    if (!isTrustedParentSettingsMessage(event)) return;
    const settings = (message.payload as { settings?: Settings } | undefined)?.settings;
    if (settings) applyTrustedShellSettings(settings);
    handler(message, event);
  };
  const offs = SETTINGS_MESSAGE_TYPES.map((type) => addMessageListener(type, guarded));
  return () => {
    for (const off of offs) off();
  };
}
