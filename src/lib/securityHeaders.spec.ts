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

describe('security-headers.conf', () => {
  it('sends script-src, object-src, and base-uri', () => {
    const conf = readFileSync(confPath, 'utf8');
    expect(conf).toContain(
      `add_header Content-Security-Policy "script-src 'self'; object-src 'none'; base-uri 'none'" always;`,
    );
  });
});

describe('frame-ancestors entrypoint', () => {
  const scriptPath = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../docker/40-shellui-frame-ancestors.sh',
  );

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
});
