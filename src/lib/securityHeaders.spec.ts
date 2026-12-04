import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const confPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../docker/security-headers.conf',
);
const scriptPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../docker/40-shellui-frame-ancestors.sh',
);

describe('security-headers.conf', () => {
  it('sends script-src, object-src, and base-uri', () => {
    const conf = readFileSync(confPath, 'utf8');
    expect(conf).toContain(
      `add_header Content-Security-Policy "script-src 'self'; object-src 'none'; base-uri 'none'" always;`,
    );
  });
});

describe('frame-ancestors entrypoint', () => {
  it('writes exact http(s) origins for the app and keeps the header', () => {
    const dir = mkdtempSync(join(tmpdir(), 'shellui-frame-'));
    const conf = join(dir, 'frame-ancestors.conf');
    const json = join(dir, 'parent-origins.json');
    execFileSync('sh', [scriptPath], {
      env: {
        ...process.env,
        FRAME_ANCESTORS: "https://dashboard.example.com https://*.evil.com 'self'",
        FRAME_ANCESTORS_CONF: conf,
        PARENT_ORIGINS_JSON: json,
      },
    });
    expect(readFileSync(conf, 'utf8')).toContain(
      "frame-ancestors https://dashboard.example.com https://*.evil.com 'self'",
    );
    expect(readFileSync(json, 'utf8').trim()).toBe('["https://dashboard.example.com"]');
  });

  it('accepts an IPv6 origin in the header and parent-origins.json', () => {
    const dir = mkdtempSync(join(tmpdir(), 'shellui-frame-'));
    const conf = join(dir, 'frame-ancestors.conf');
    const json = join(dir, 'parent-origins.json');
    const origin = 'https://[2001:db8::1]:8443';
    execFileSync('sh', [scriptPath], {
      env: {
        ...process.env,
        FRAME_ANCESTORS: origin,
        FRAME_ANCESTORS_CONF: conf,
        PARENT_ORIGINS_JSON: json,
      },
    });
    expect(readFileSync(conf, 'utf8')).toContain(`frame-ancestors ${origin}`);
    expect(readFileSync(json, 'utf8').trim()).toBe(`["${origin}"]`);
  });

  it('drops http IPv6 origins outside dev and keeps them when dev is on', () => {
    const listed = 'http://[::1] http://[::1]:5173 https://[2001:db8::1]:8443';
    const outside = runEntrypoint(listed, { DEV: '' });
    expect(outside.conf).not.toContain('http://[::1]');
    expect(outside.conf).toContain('https://[2001:db8::1]:8443');
    expect(outside.json).toBe('["https://[2001:db8::1]:8443"]');

    const dev = runEntrypoint(listed, { DEV: '1' });
    expect(dev.conf).toContain('http://[::1]');
    expect(dev.conf).toContain('http://[::1]:5173');
    expect(dev.json).toBe('["http://[::1]","http://[::1]:5173","https://[2001:db8::1]:8443"]');
  });

  it('writes an IPv4-mapped IPv6 origin as IPv4', () => {
    const dotted = runEntrypoint('http://[::ffff:192.0.2.1]:8080', { DEV: '' });
    expect(dotted.conf).toContain('frame-ancestors http://192.0.2.1:8080');
    expect(dotted.conf).not.toContain('::ffff');
    expect(dotted.json).toBe('["http://192.0.2.1:8080"]');

    const hex = runEntrypoint('https://[::FFFF:c000:201]', { DEV: '' });
    expect(hex.conf).toContain('frame-ancestors https://192.0.2.1');
    expect(hex.json).toBe('["https://192.0.2.1"]');
  });
});

function runEntrypoint(ancestors: string, extra: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'shellui-frame-'));
  const conf = join(dir, 'frame-ancestors.conf');
  const json = join(dir, 'parent-origins.json');
  execFileSync('sh', [scriptPath], {
    env: {
      ...process.env,
      ...extra,
      FRAME_ANCESTORS: ancestors,
      FRAME_ANCESTORS_CONF: conf,
      PARENT_ORIGINS_JSON: json,
    },
  });
  return {
    conf: readFileSync(conf, 'utf8'),
    json: readFileSync(json, 'utf8').trim(),
  };
}
