import { describe, expect, it } from 'vitest';
import { resolveAdminAppUrl } from './resolveAdminAppUrl';

describe('resolveAdminAppUrl', () => {
  it('does not return javascript or data URLs', () => {
    expect(resolveAdminAppUrl('javascript:alert(1)', null)).not.toBe('javascript:alert(1)');
    expect(resolveAdminAppUrl('data:text/html,x', null)).not.toBe('data:text/html,x');
    expect(resolveAdminAppUrl('javascript:alert(1)', null)).toBeNull();
    expect(resolveAdminAppUrl('data:text/html,x', null)).toBeNull();
  });

  it('keeps an absolute https URL unchanged', () => {
    expect(resolveAdminAppUrl('https://files.example/', null)).toBe('https://files.example/');
  });

  it('joins a single-slash path only to an absolute http(s) identity base', () => {
    expect(resolveAdminAppUrl('/admin/', 'https://id.example/')).toBe('https://id.example/admin/');
    expect(resolveAdminAppUrl('/admin/', null)).toBeNull();
    expect(resolveAdminAppUrl('/admin/', 'javascript:alert(1)')).toBeNull();
    expect(resolveAdminAppUrl('//evil.example', 'https://id.example')).toBeNull();
  });
});
