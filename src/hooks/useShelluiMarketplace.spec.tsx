import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useShelluiMarketplace } from '@/hooks/useShelluiMarketplace';
import { snapshotTrustedShellSettings } from '@/lib/trustedShellSettings';

describe('useShelluiMarketplace', () => {
  it('drops a service URL that is not absolute http(s)', () => {
    snapshotTrustedShellSettings({ marketplace: { apiUrl: '//evil.example' } });
    const { result } = renderHook(() => useShelluiMarketplace());
    expect(result.current).toBeNull();
  });

  it('keeps an absolute https URL', () => {
    snapshotTrustedShellSettings({ marketplace: { apiUrl: 'https://marketplace.example/' } });
    const { result } = renderHook(() => useShelluiMarketplace());
    expect(result.current).toBe('https://marketplace.example');
  });
});
