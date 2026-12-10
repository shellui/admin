import { expectedParentOrigin } from '@/lib/parentOrigin';

/**
 * True when an administration app URL has the exact origin of the shell that embeds admin.
 * That page belongs to the shell itself, which already holds the session, so admin may
 * hand it the access token. Any other origin still needs `safeForAuthToken`.
 */
export function isShellOriginAppUrl(
  url: string,
  parentOrigin: string | null = expectedParentOrigin(),
): boolean {
  if (!parentOrigin) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return parsed.origin === parentOrigin;
  } catch {
    return false;
  }
}
