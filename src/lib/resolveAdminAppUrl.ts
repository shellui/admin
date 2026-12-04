const HTTP_URL = /^https?:\/\//i;

/**
 * Absolute http(s) URL, or a single-slash path joined to an absolute http(s)
 * identity base. Anything else is left out of navigation.
 */
export function resolveAdminAppUrl(
  rawUrl: string | undefined,
  authBackendBaseUrl: string | null,
): string | null {
  const url = rawUrl?.trim();
  if (!url) return null;
  if (HTTP_URL.test(url)) return url;
  if (!url.startsWith('/') || url.startsWith('//')) return null;
  const base = authBackendBaseUrl?.trim().replace(/\/+$/, '') ?? '';
  if (!HTTP_URL.test(base)) return null;
  return `${base}${url}`;
}
