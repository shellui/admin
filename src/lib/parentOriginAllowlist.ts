/**
 * Origins that may embed this build and pass shell settings.
 * The published build allows the official dashboard. `VITE_SHELL_PARENT_ORIGINS`
 * adds origins at build time. The Docker image appends `FRAME_ANCESTORS` via
 * `/parent-origins.json`. Dev builds also allow loopback.
 */

const BUILTIN_PARENT_ORIGINS = ['https://dashboard.shellui.com'];

export type ParentOriginAllowlistEnv = {
  dev: boolean;
  extra?: string;
};

let runtimeParentOrigins: string[] = [];

function defaultEnv(): ParentOriginAllowlistEnv {
  return {
    dev: import.meta.env.DEV,
    extra: import.meta.env.VITE_SHELL_PARENT_ORIGINS,
  };
}

/** Four decimal octets from 0 to 255, or null. */
function canonicalIpv4(text: string): string | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^(?:0|[1-9]\d{0,2})$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    nums.push(n);
  }
  return nums.join('.');
}

/**
 * IPv4 form of an IPv4-mapped IPv6 host (`::ffff:a.b.c.d` or `::ffff:hhhh:hhhh`).
 * `hostname` may include the brackets `URL.hostname` keeps in Node.
 */
function mappedIpv4(hostname: string): string | null {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const dotted = /^(?:(?:0:){5}ffff|::ffff):(\d{1,3}(?:\.\d{1,3}){3})$/.exec(host);
  if (dotted) return canonicalIpv4(dotted[1]);
  const hex = /^(?:(?:0:){5}ffff|::ffff):([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host);
  if (!hex) return null;
  const hi = Number.parseInt(hex[1], 16);
  const lo = Number.parseInt(hex[2], 16);
  return `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
}

/** `scheme://host[:port]`, or null when the value is not an absolute http(s) URL. */
function httpOrigin(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('*')) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    const mapped = mappedIpv4(url.hostname);
    if (mapped) {
      const port = url.port ? `:${url.port}` : '';
      return `${url.protocol}//${mapped}${port}`;
    }
    return url.origin;
  } catch {
    return null;
  }
}

/** Outside dev, an IPv6 parent must use https. */
function isIpv6HttpOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && url.hostname.includes(':');
  } catch {
    return false;
  }
}

function isLoopbackOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.replace(/^\[|\]$/g, '');
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

function configuredOrigins(extra: string | undefined): string[] {
  const found: string[] = [];
  const add = (value: string) => {
    const origin = httpOrigin(value);
    if (origin && !found.includes(origin)) found.push(origin);
  };
  for (const origin of BUILTIN_PARENT_ORIGINS) add(origin);
  for (const part of (extra ?? '').split(/[\s,]+/)) add(part);
  for (const origin of runtimeParentOrigins) add(origin);
  return found;
}

export function isAllowedParentOrigin(
  origin: string | null | undefined,
  env: ParentOriginAllowlistEnv = defaultEnv(),
): boolean {
  if (!origin) return false;
  const normalized = httpOrigin(origin);
  if (!normalized) return false;
  if (!env.dev && isIpv6HttpOrigin(normalized)) return false;
  if (configuredOrigins(env.extra).includes(normalized)) return true;
  return env.dev && isLoopbackOrigin(normalized);
}

/** Replace origins published by the image. Invalid entries are ignored. */
export function setRuntimeParentOrigins(values: readonly unknown[]): void {
  const next: string[] = [];
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const origin = httpOrigin(value);
    if (origin && !next.includes(origin)) next.push(origin);
  }
  runtimeParentOrigins = next;
}

export function resetRuntimeParentOrigins(): void {
  runtimeParentOrigins = [];
}

/** Load `/parent-origins.json` when this host publishes one. Missing or invalid files leave the build-time list in place. */
export async function loadRuntimeParentOrigins(): Promise<void> {
  try {
    const response = await fetch('/parent-origins.json', { cache: 'no-store' });
    if (!response.ok) return;
    const body: unknown = await response.json();
    if (!Array.isArray(body)) return;
    setRuntimeParentOrigins(body);
  } catch {
    // GitHub Pages and local dev have no runtime file.
  }
}
