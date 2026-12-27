import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isAllowedParentOrigin } from './parentOriginAllowlist';

// The GitHub Pages build serves admin.shellui.com and has no /parent-origins.json.
// Its Build step sets VITE_SHELL_PARENT_ORIGINS for the other shells that embed the admin.
const workflow = readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../../.github/workflows/deploy.yml'),
  'utf8',
);

function pagesParentOrigins(): string {
  const build = /\n {6}- name: Build\n([\s\S]*?)\n {8}run: pnpm build\n?/.exec(workflow);
  if (!build) throw new Error('no Build step in deploy.yml');
  const value = /\n {10}VITE_SHELL_PARENT_ORIGINS: (.+)/.exec(build[1]);
  return value ? value[1].trim().replace(/^["']|["']$/g, '') : '';
}

describe('GitHub Pages parent origins', () => {
  const extra = pagesParentOrigins();
  const prod = { dev: false, extra };

  it('lets the playground and its preview host embed the admin', () => {
    expect(isAllowedParentOrigin('https://playground.shellui.com', prod)).toBe(true);
    expect(isAllowedParentOrigin('https://playground-preview.shellui.com', prod)).toBe(true);
    expect(isAllowedParentOrigin('https://dashboard.shellui.com', prod)).toBe(true);
  });

  it('lets the Seven23 shells embed the admin', () => {
    expect(isAllowedParentOrigin('https://app.seven23.io', prod)).toBe(true);
    expect(isAllowedParentOrigin('https://next.seven23.io', prod)).toBe(true);
    expect(isAllowedParentOrigin('https://seven23.io', prod)).toBe(false);
  });

  it('lists only exact https origins', () => {
    const origins = extra.split(/\s+/).filter(Boolean);
    expect(origins.length).toBeGreaterThan(0);
    for (const origin of origins) {
      expect(origin).toMatch(/^https:\/\/[a-z0-9.-]+$/);
    }
  });

  it('keeps other parents and lookalike hosts out', () => {
    expect(isAllowedParentOrigin('https://playground.shellui.com.evil.example', prod)).toBe(false);
    expect(isAllowedParentOrigin('http://playground.shellui.com', prod)).toBe(false);
    expect(isAllowedParentOrigin('tauri://localhost', prod)).toBe(false);
    expect(isAllowedParentOrigin('https://evil.example', prod)).toBe(false);
  });
});
